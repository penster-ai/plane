# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Page discussion comments and named page versions."""

# Django imports
from django.conf import settings
from django.db import models
from django.utils.html import strip_tags

# Module imports
from plane.db.models import BaseModel


class PageComment(BaseModel):
    """A comment in the discussion at the bottom of a page."""

    workspace = models.ForeignKey("db.Workspace", on_delete=models.CASCADE, related_name="penster_page_comments")
    project = models.ForeignKey("db.Project", on_delete=models.CASCADE, related_name="penster_page_comments")
    page = models.ForeignKey("db.Page", on_delete=models.CASCADE, related_name="penster_comments")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="penster_page_comments"
    )
    comment_html = models.TextField(blank=True, default="<p></p>")
    comment_stripped = models.TextField(blank=True, default="")
    comment_json = models.JSONField(blank=True, default=dict)
    edited_at = models.DateTimeField(null=True, blank=True)
    reactions = models.JSONField(blank=True, default=dict)  # {"128077": ["<user id>", ...]}

    class Meta:
        db_table = "penster_page_comments"
        ordering = ("created_at",)
        indexes = [models.Index(fields=["page", "created_at"], name="penster_pc_page_created_idx")]

    def save(self, *args, **kwargs):
        self.comment_stripped = strip_tags(self.comment_html or "").strip()
        super().save(*args, **kwargs)


class PageVersionLabel(BaseModel):
    """A name for a page version ("v1.0 - approved"). Named versions are kept forever (not pruned)."""

    version = models.OneToOneField("db.PageVersion", on_delete=models.CASCADE, related_name="penster_label")
    page = models.ForeignKey("db.Page", on_delete=models.CASCADE, related_name="penster_version_labels")
    label = models.CharField(max_length=255)

    class Meta:
        db_table = "penster_page_version_labels"
        ordering = ("-created_at",)
