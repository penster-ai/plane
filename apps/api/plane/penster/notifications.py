# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""In-app notifications for @mentions inside page discussion comments."""

# Python imports
import logging

# Module imports
from plane.bgtasks.notification_task import (
    extract_comment_mentions,
    get_new_comment_mentions,
)
from plane.db.models import Notification, ProjectMember, UserNotificationPreference

logger = logging.getLogger("plane.api")


def notify_page_comment_mentions(comment, actor_id, previous_html=None):
    """Create an in-app notification for every user newly @mentioned in a page comment.

    - New comment  (previous_html is None): notify every mentioned user.
    - Edited comment: notify only users mentioned now but not before.

    Mentioned users who are the actor, are not active members of the page's
    project, or who turned mention notifications off are skipped. Best-effort:
    any failure is logged and never breaks commenting.
    """
    try:
        if previous_html is None:
            mention_ids = extract_comment_mentions(comment.comment_html)
        else:
            mention_ids = get_new_comment_mentions(comment.comment_html, previous_html)

        # unique ids, excluding the person who wrote the comment
        mention_ids = {str(m) for m in mention_ids if str(m) != str(actor_id)}
        if not mention_ids:
            return

        # keep only active members of this project
        member_ids = {
            str(m)
            for m in ProjectMember.objects.filter(
                project_id=comment.project_id, member_id__in=mention_ids, is_active=True
            ).values_list("member_id", flat=True)
        }
        if not member_ids:
            return

        # drop users who turned mention notifications off (absent row == default on)
        opted_out = {
            str(u)
            for u in UserNotificationPreference.objects.filter(user_id__in=member_ids, mention=False).values_list(
                "user_id", flat=True
            )
        }
        receivers = member_ids - opted_out
        if not receivers:
            return

        page = comment.page
        page_payload = {
            "id": str(page.id),
            "name": page.name or "Untitled",
            "project": str(comment.project_id),
            "comment_id": str(comment.id),
        }

        Notification.objects.bulk_create(
            [
                Notification(
                    workspace_id=comment.workspace_id,
                    project_id=comment.project_id,
                    sender="in_app:page_comment:mentioned",
                    triggered_by_id=actor_id,
                    receiver_id=receiver_id,
                    entity_identifier=page.id,
                    entity_name="page",
                    title=page.name or "Untitled",
                    message_html=comment.comment_html,
                    data={"page": page_payload},
                )
                for receiver_id in receivers
            ],
            batch_size=100,
        )
    except Exception:
        logger.exception("Failed to create page comment mention notifications")
