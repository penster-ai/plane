# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Page tree (nested pages) for a project: list the whole hierarchy and move pages within it.

Used by the workspace Wiki (a project whose pages are shown as a tree), but works for any project.
"""

# Python imports
import re

# Django imports
from django.db import transaction
from django.db.models import Max, Q

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import allow_permission, ROLE
from plane.db.models import Page, UserFavorite, UserRecentVisit

from ..base import BaseAPIView


def _visible_pages(request, slug, project_id):
    """Non-archived pages of the project that the user may see (public, or private and their own)."""
    return Page.objects.filter(
        workspace__slug=slug,
        projects__id=project_id,
        project_pages__deleted_at__isnull=True,
        projects__project_projectmember__member=request.user,
        projects__project_projectmember__is_active=True,
        archived_at__isnull=True,
    ).filter(Q(owned_by=request.user) | Q(access=0))


def is_descendant(page_id, candidate_parent_id):
    """True if candidate_parent_id is page_id itself or lies anywhere below it (would create a cycle)."""
    current = candidate_parent_id
    seen = set()
    while current and current not in seen:
        if str(current) == str(page_id):
            return True
        seen.add(current)
        current = Page.objects.filter(pk=current).values_list("parent_id", flat=True).first()
    return False


class PageTreeEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def get(self, request, slug, project_id):
        pages = (
            _visible_pages(request, slug, project_id)
            .distinct()
            .values("id", "name", "parent_id", "sort_order", "access", "owned_by_id", "logo_props", "is_locked")
            .order_by("sort_order", "created_at")
        )
        visible_ids = {str(p["id"]) for p in pages}
        result = []
        for p in pages:
            parent_id = str(p["parent_id"]) if p["parent_id"] else None
            # a child whose parent the user cannot see (private / archived) is shown at the top level
            result.append({**p, "id": str(p["id"]), "parent_id": parent_id if parent_id in visible_ids else None})
        return Response(result, status=status.HTTP_200_OK)


class PageTreeMoveEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, page_id):
        page = _visible_pages(request, slug, project_id).filter(pk=page_id).first()
        if not page:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.is_locked:
            return Response({"error": "Page is locked"}, status=status.HTTP_400_BAD_REQUEST)

        parent_id = request.data.get("parent_id") or None
        if parent_id:
            if not _visible_pages(request, slug, project_id).filter(pk=parent_id).exists():
                return Response({"error": "Parent page not found"}, status=status.HTTP_400_BAD_REQUEST)
            if is_descendant(page.id, parent_id):
                return Response(
                    {"error": "A page cannot be moved inside itself"}, status=status.HTTP_400_BAD_REQUEST
                )

        sort_order = request.data.get("sort_order")
        with transaction.atomic():
            if sort_order is None:
                # append as the last child of the new parent
                siblings = Page.objects.filter(
                    projects__id=project_id, project_pages__deleted_at__isnull=True, parent_id=parent_id
                ).exclude(pk=page.id)
                sort_order = (siblings.aggregate(m=Max("sort_order"))["m"] or 0) + 10000
            page.parent_id = parent_id
            page.sort_order = float(sort_order)
            page.save(update_fields=["parent", "sort_order", "updated_at"])
        return Response(
            {"id": str(page.id), "parent_id": str(parent_id) if parent_id else None, "sort_order": page.sort_order},
            status=status.HTTP_200_OK,
        )


_EMPTY_PARAGRAPH = re.compile(r"<p[^>]*>\s*(<br\s*/?>)?\s*</p>", re.I)


def is_blank_page(page):
    """No title and nothing in the body: only empty paragraphs (an image, table, embed... counts as content)."""
    if (page.name or "").strip():
        return False
    if (page.description_stripped or "").strip():
        return False
    return _EMPTY_PARAGRAPH.sub("", page.description_html or "").strip() == ""


class PageDiscardIfEmptyEndpoint(BaseAPIView):
    """Silently delete a page its owner opened and left without writing anything (no title, no content, no
    sub-pages). Called by the web app when you navigate away from such a page; refuses anything else."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, page_id):
        page = _visible_pages(request, slug, project_id).filter(pk=page_id).first()
        if not page or page.owned_by_id != request.user.id:
            return Response({"discarded": False}, status=status.HTTP_200_OK)
        has_children = Page.objects.filter(parent_id=page.id, deleted_at__isnull=True).exists()
        if page.is_locked or page.archived_at or has_children or not is_blank_page(page):
            return Response({"discarded": False}, status=status.HTTP_200_OK)
        page.delete()
        UserFavorite.objects.filter(
            project=project_id, workspace__slug=slug, entity_identifier=page_id, entity_type="page"
        ).delete()
        UserRecentVisit.objects.filter(
            project_id=project_id, workspace__slug=slug, entity_identifier=page_id, entity_name="page"
        ).delete(soft=False)
        return Response({"discarded": True}, status=status.HTTP_200_OK)
