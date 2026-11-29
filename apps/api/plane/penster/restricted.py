# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Restricted projects (Penster fork): e.g. HRMS.

A restricted project is visible only to its members. Unlike Plane's private projects, workspace admins can't
see it in the project list or join it on their own; a project admin has to add them (Settings > Members).
"""

# Python imports
import os

# Django imports
from django.db.models import Q

# Module imports
from plane.db.models import ProjectMember

RESTRICTED_PROJECT_IDENTIFIERS = frozenset(
    s.strip().upper() for s in os.environ.get("PENSTER_RESTRICTED_PROJECTS", "HRMS").split(",") if s.strip()
)


def is_restricted(project):
    return bool(project) and (project.identifier or "").upper() in RESTRICTED_PROJECT_IDENTIFIERS


def hide_restricted(projects, user):
    """Drop restricted projects the user isn't an active member of (for every workspace role)."""
    if not RESTRICTED_PROJECT_IDENTIFIERS:
        return projects
    member_of = ProjectMember.objects.filter(member=user, is_active=True).values("project_id")
    return projects.exclude(Q(identifier__in=RESTRICTED_PROJECT_IDENTIFIERS) & ~Q(id__in=member_of))
