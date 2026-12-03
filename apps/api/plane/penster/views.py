# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Page discussion comments and named page versions (Penster fork additions)."""

# Python imports
import base64

# Django imports
from django.db import transaction
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import UserLiteSerializer
from plane.app.views.base import BaseAPIView
from plane.app.views.page.tree import _visible_pages
from plane.db.models import PageVersion, ProjectMember
from plane.utils.content_validator import validate_html_content

from .models import PageComment, PageVersionLabel
from .notifications import notify_page_comment_mentions


def _comment_json(c):
    return {
        "id": str(c.id),
        "page": str(c.page_id),
        "project": str(c.project_id),
        "workspace": str(c.workspace_id),
        "actor": str(c.actor_id) if c.actor_id else None,
        "actor_detail": UserLiteSerializer(c.actor).data if c.actor_id else None,
        "comment_html": c.comment_html,
        "comment_stripped": c.comment_stripped,
        "comment_json": c.comment_json,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
        "edited_at": c.edited_at,
        "access": "INTERNAL",
        "reactions": c.reactions or {},
        "comment_reactions": [],
        "attachments": [],
    }


def _clean_html(value):
    ok, error, sanitized = validate_html_content(value or "")
    if not ok:
        return None, error
    return sanitized if sanitized is not None else value, None


def _is_admin(request, slug, project_id):
    return ProjectMember.objects.filter(
        workspace__slug=slug, project_id=project_id, member=request.user, role=20, is_active=True
    ).exists()


class PageCommentEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def get(self, request, slug, project_id, page_id):
        if not _visible_pages(request, slug, project_id).filter(pk=page_id).exists():
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        comments = PageComment.objects.filter(page_id=page_id, project_id=project_id).select_related("actor")
        return Response([_comment_json(c) for c in comments], status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, page_id):
        page = _visible_pages(request, slug, project_id).filter(pk=page_id).first()
        if not page:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        html, error = _clean_html(request.data.get("comment_html"))
        if html is None:
            return Response({"error": error or "Invalid comment"}, status=status.HTTP_400_BAD_REQUEST)
        comment = PageComment(
            page=page,
            project_id=project_id,
            workspace_id=page.workspace_id,
            actor=request.user,
            comment_html=html,
            comment_json=request.data.get("comment_json") or {},
        )
        comment.save()
        if not comment.comment_stripped and "<img" not in html and "image-component" not in html:
            comment.delete(soft=False)
            return Response({"error": "Comment is empty"}, status=status.HTTP_400_BAD_REQUEST)
        notify_page_comment_mentions(comment, request.user.id)
        return Response(_comment_json(comment), status=status.HTTP_201_CREATED)


class PageCommentDetailEndpoint(BaseAPIView):
    def _get(self, request, slug, project_id, page_id, comment_id):
        if not _visible_pages(request, slug, project_id).filter(pk=page_id).exists():
            return None
        return (
            PageComment.objects.filter(pk=comment_id, page_id=page_id, project_id=project_id)
            .select_related("actor")
            .first()
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, page_id, comment_id):
        comment = self._get(request, slug, project_id, page_id, comment_id)
        if not comment:
            return Response({"error": "Comment not found"}, status=status.HTTP_404_NOT_FOUND)
        if comment.actor_id != request.user.id:
            return Response({"error": "Only the author can edit a comment"}, status=status.HTTP_403_FORBIDDEN)
        html, error = _clean_html(request.data.get("comment_html"))
        if html is None:
            return Response({"error": error or "Invalid comment"}, status=status.HTTP_400_BAD_REQUEST)
        previous_html = comment.comment_html
        comment.comment_html = html
        comment.comment_json = request.data.get("comment_json") or comment.comment_json
        comment.edited_at = timezone.now()
        comment.save()
        notify_page_comment_mentions(comment, request.user.id, previous_html=previous_html)
        return Response(_comment_json(comment), status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, page_id, comment_id):
        comment = self._get(request, slug, project_id, page_id, comment_id)
        if not comment:
            return Response({"error": "Comment not found"}, status=status.HTTP_404_NOT_FOUND)
        if comment.actor_id != request.user.id and not _is_admin(request, slug, project_id):
            return Response({"error": "Only the author or an admin can delete"}, status=status.HTTP_403_FORBIDDEN)
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _version_json(version, label):
    return {
        "id": str(version.id),
        "page": str(version.page_id),
        "workspace": str(version.workspace_id),
        "last_saved_at": version.last_saved_at,
        "owned_by": str(version.owned_by_id),
        "label": label,
        "created_at": version.created_at,
        "updated_at": version.updated_at,
    }


class PageVersionSaveEndpoint(BaseAPIView):
    """Save the page as it is now as a named version (kept forever)."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, page_id):
        page = _visible_pages(request, slug, project_id).filter(pk=page_id).first()
        if not page:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        label = (request.data.get("label") or "").strip()[:255]
        if not label:
            return Response({"error": "Give the version a name"}, status=status.HTTP_400_BAD_REQUEST)

        # the editor sends what you see right now (the server copy can lag a few seconds behind live edits)
        html, binary = page.description_html, page.description_binary
        if request.data.get("description_binary") and request.data.get("description_html"):
            try:
                binary = base64.b64decode(request.data["description_binary"])
            except (ValueError, TypeError):
                return Response({"error": "Invalid document"}, status=status.HTTP_400_BAD_REQUEST)
            html, error = _clean_html(request.data["description_html"])
            if html is None:
                return Response({"error": error or "Invalid document"}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            version = PageVersion.objects.create(
                page_id=page.id,
                workspace_id=page.workspace_id,
                description_html=html,
                description_binary=binary,
                description_json=page.description_json if html == page.description_html else {},
                owned_by_id=request.user.id,
                last_saved_at=timezone.now(),
            )
            PageVersionLabel.objects.create(version=version, page_id=page.id, label=label)
        return Response(_version_json(version, label), status=status.HTTP_201_CREATED)


class PageVersionLabelEndpoint(BaseAPIView):
    """Name (or un-name with an empty label) an existing version."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, page_id, version_id):
        if not _visible_pages(request, slug, project_id).filter(pk=page_id).exists():
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        version = PageVersion.objects.filter(pk=version_id, page_id=page_id).first()
        if not version:
            return Response({"error": "Version not found"}, status=status.HTTP_404_NOT_FOUND)
        label = (request.data.get("label") or "").strip()[:255]
        existing = PageVersionLabel.all_objects.filter(version=version).first()
        if not label:
            if existing:
                existing.delete(soft=False)
            return Response(_version_json(version, None), status=status.HTTP_200_OK)
        if existing:
            existing.label, existing.deleted_at = label, None
            existing.save(update_fields=["label", "deleted_at", "updated_at"])
        else:
            PageVersionLabel.objects.create(version=version, page_id=page_id, label=label)
        return Response(_version_json(version, label), status=status.HTTP_200_OK)


class PageCommentReactionEndpoint(BaseAPIView):
    """Toggle an emoji reaction on a page comment: {"reaction": "128077", "action": "add" | "remove"}."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, page_id, comment_id):
        if not _visible_pages(request, slug, project_id).filter(pk=page_id).exists():
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        reaction = str(request.data.get("reaction") or "")[:64]
        if not reaction or not all(part.isdigit() for part in reaction.split("-")):
            return Response({"error": "Invalid reaction"}, status=status.HTTP_400_BAD_REQUEST)
        user_id = str(request.user.id)
        with transaction.atomic():
            comment = (
                PageComment.objects.select_for_update()
                .filter(pk=comment_id, page_id=page_id, project_id=project_id)
                .first()
            )
            if not comment:
                return Response({"error": "Comment not found"}, status=status.HTTP_404_NOT_FOUND)
            reactions = dict(comment.reactions or {})
            users = [u for u in reactions.get(reaction, []) if u != user_id]
            if request.data.get("action") != "remove":
                users.append(user_id)
            if users:
                reactions[reaction] = users
            else:
                reactions.pop(reaction, None)
            comment.reactions = reactions
            comment.save(update_fields=["reactions", "updated_at"])
        return Response({"reactions": reactions}, status=status.HTTP_200_OK)
