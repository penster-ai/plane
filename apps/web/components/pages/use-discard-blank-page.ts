/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef } from "react";
import { unset } from "lodash-es";
import { runInAction } from "mobx";
import { mutate } from "swr";
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useUser } from "@/hooks/store/user";
import { PageTreeService } from "@/services/page/page-tree.service";
import type { TPageTreeNode } from "@/services/page/page-tree.service";
import type { TPageInstance } from "@/store/pages/base-page";
import { wikiTreeKey } from "@/components/wiki/wiki-tree";

const pageTreeService = new PageTreeService();
const EMPTY_PARAGRAPHS = /<p[^>]*>\s*(<br\s*\/?>)?\s*<\/p>/gi;

const hasBodyContent = (page: TPageInstance | undefined): boolean => {
  const editor = page?.editor?.editorRef;
  if (!editor) return false;
  try {
    if (editor.getDocumentInfo().characters > 0) return true;
    // no text, but maybe an image, table, embed, list...
    return editor.getDocument().html.replace(EMPTY_PARAGRAPHS, "").trim() !== "";
  } catch {
    return true; // when unsure, keep the page
  }
};

/**
 * A page you opened (usually just created with +) and left without typing a title or anything in it is deleted
 * silently, so blank "Untitled" pages don't pile up. The server re-checks that it is blank, yours and has no
 * sub-pages before deleting, so a page that has content saved is never removed.
 */
export const useDiscardBlankPageOnLeave = (
  workspaceSlug: string,
  projectId: string,
  pageId: string,
  page: TPageInstance | undefined
) => {
  const { data: currentUser } = useUser();
  const pageStore = usePageStore(EPageStoreType.PROJECT);
  const { getPageById } = pageStore;
  const touched = useRef(false);
  const userId = useRef<string | undefined>(undefined);
  userId.current = currentUser?.id;
  const name = page?.name;
  const editorRef = page?.editor?.editorRef;

  // runs first: a new visit starts untouched; on leaving (another page or route) a blank page is discarded
  useEffect(() => {
    touched.current = false;
    return () => {
      const current = getPageById(pageId);
      if (
        touched.current ||
        !current ||
        !userId.current ||
        current.owned_by !== userId.current ||
        current.name?.trim() ||
        current.archived_at ||
        current.is_locked
      )
        return;
      const discard = async () => {
        try {
          const result = await pageTreeService.discardIfEmpty(workspaceSlug, projectId, pageId);
          if (!result?.discarded) return;
          // already deleted on the server: drop it from the sidebar tree and the pages list right away
          // (the store's removePage would call the delete API again)
          await mutate(wikiTreeKey(projectId), (nodes?: TPageTreeNode[]) => nodes?.filter((n) => n.id !== pageId), {
            revalidate: true,
          });
          runInAction(() => unset(pageStore.data, [pageId]));
        } catch {
          // not discarded: the page simply stays
        }
      };
      void discard();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId, workspaceSlug, projectId]);

  // anything typed in the title or the body during this visit keeps the page
  useEffect(() => {
    if (name?.trim()) touched.current = true;
  }, [name]);
  useEffect(() => {
    if (!editorRef) return;
    const check = () => {
      if (!touched.current && hasBodyContent(page)) touched.current = true;
    };
    check();
    return editorRef.onStateChange(check);
  }, [editorRef, page]);
};
