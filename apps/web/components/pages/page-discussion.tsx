/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { setToast } from "@plane/blocks/toast";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { EFileAssetType } from "@plane/types";
import type { TCommentsOperations } from "@plane/types";
import { copyUrlToClipboard, formatTextList } from "@plane/utils";
// components
import { CommentsWrapper } from "@/components/comments";
// hooks
import { useEditorAsset } from "@/hooks/store/use-editor-asset";
import { useMember } from "@/hooks/store/use-member";
import { useUser, useUserPermissions } from "@/hooks/store/user";
// services
import { PageExtrasService } from "@/services/page/page-extras.service";
import type { TPageComment } from "@/services/page/page-extras.service";

const service = new PageExtrasService();

type Props = {
  workspaceSlug: string;
  projectId: string;
  pageId: string;
  isArchived?: boolean;
  className?: string;
};

/** Discussion at the bottom of a page: comments with @mentions, images and reactions (Plane's comment UI). */
export const PageDiscussion = observer(function PageDiscussion(props: Props) {
  const { workspaceSlug, projectId, pageId, isArchived, className } = props;
  const { data: currentUser } = useUser();
  const { allowPermissions } = useUserPermissions();
  const canComment =
    !isArchived &&
    allowPermissions(
      [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      EUserPermissionsLevel.PROJECT,
      workspaceSlug,
      projectId
    );
  const { getUserDetails } = useMember();
  const { uploadEditorAsset, duplicateEditorAsset } = useEditorAsset();

  const swrKey = `PENSTER_PAGE_COMMENTS_${pageId}`;
  const { data: comments, mutate } = useSWR(
    pageId ? swrKey : null,
    () => service.listComments(workspaceSlug, projectId, pageId),
    { refreshInterval: 30000, revalidateOnFocus: true }
  );

  const byId = useMemo(() => new Map((comments ?? []).map((c) => [c.id, c])), [comments]);

  const operations: TCommentsOperations = useMemo(() => {
    const setReactions = (commentId: string, reactions: Record<string, string[]>) =>
      mutate(
        (list?: TPageComment[]) => list?.map((c) => (c.id === commentId ? Object.assign({}, c, { reactions }) : c)),
        { revalidate: false }
      );
    const ops: TCommentsOperations = {
      copyCommentLink: (id) => {
        const url = `${window.location.origin}${window.location.pathname}#comment-${id}`;
        void copyUrlToClipboard(url).then(() => setToast({ type: "success", title: "Link copied" }));
      },
      createComment: async (data) => {
        try {
          const created = await service.createComment(workspaceSlug, projectId, pageId, data);
          await mutate();
          return created;
        } catch (error: unknown) {
          setToast({ type: "error", title: (error as { error?: string })?.error ?? "Comment could not be added" });
          return undefined;
        }
      },
      updateComment: async (commentId, data) => {
        try {
          await service.updateComment(workspaceSlug, projectId, pageId, commentId, data);
          await mutate();
        } catch {
          setToast({ type: "error", title: "Comment could not be updated" });
        }
      },
      removeComment: async (commentId) => {
        try {
          await service.deleteComment(workspaceSlug, projectId, pageId, commentId);
          await mutate();
        } catch {
          setToast({ type: "error", title: "Comment could not be deleted" });
        }
      },
      // images in comments are stored as page assets, so everyone who can see the page can see them
      uploadCommentAsset: async (blockId, file) =>
        await uploadEditorAsset({
          blockId,
          data: { entity_identifier: pageId, entity_type: EFileAssetType.PAGE_DESCRIPTION },
          file,
          projectId,
          workspaceSlug,
        }),
      duplicateCommentAsset: async (assetId) =>
        await duplicateEditorAsset({
          assetId,
          entityId: pageId,
          entityType: EFileAssetType.PAGE_DESCRIPTION,
          projectId,
          workspaceSlug,
        }),
      addCommentReaction: async (commentId, reaction) => {
        const res = await service.reactToComment(workspaceSlug, projectId, pageId, commentId, reaction, "add");
        await setReactions(commentId, res.reactions);
      },
      deleteCommentReaction: async (commentId, reaction) => {
        const res = await service.reactToComment(workspaceSlug, projectId, pageId, commentId, reaction, "remove");
        await setReactions(commentId, res.reactions);
      },
      react: async (commentId, reaction, userReactions) => {
        try {
          if (userReactions.includes(reaction)) await ops.deleteCommentReaction(commentId, reaction);
          else await ops.addCommentReaction(commentId, reaction);
        } catch {
          setToast({ type: "error", title: "Reaction could not be saved" });
        }
      },
      // reactions are stored as {emoji: [user ids]}: the "reaction ids" handed to Plane's UI are user ids
      reactionIds: (commentId) => byId.get(commentId)?.reactions ?? {},
      userReactions: (commentId) => {
        const reactions = byId.get(commentId)?.reactions ?? {};
        return currentUser ? Object.keys(reactions).filter((r) => reactions[r]?.includes(currentUser.id)) : [];
      },
      getReactionUsers: (reaction, reactionIds) =>
        formatTextList(
          (reactionIds?.[reaction] ?? [])
            .map((userId) => getUserDetails(userId)?.display_name)
            .filter((name): name is string => !!name)
        ),
    };
    return ops;
  }, [
    byId,
    currentUser,
    duplicateEditorAsset,
    getUserDetails,
    mutate,
    pageId,
    projectId,
    uploadEditorAsset,
    workspaceSlug,
  ]);

  if (!comments) return null;

  return (
    <section className={className} aria-label="Discussion">
      <h3 className="mb-2 text-body-xs-semibold tracking-wide text-tertiary uppercase">
        Discussion{comments.length > 0 ? ` · ${comments.length}` : ""}
      </h3>
      <CommentsWrapper
        projectId={projectId}
        entityId={pageId}
        isEditingAllowed={canComment}
        activityOperations={operations}
        comments={comments}
      />
    </section>
  );
});
