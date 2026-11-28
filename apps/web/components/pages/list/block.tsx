/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Logo } from "@plane/blocks/emoji-icon-picker";
import { PagesOutline } from "@makeplane/propel/icons";
// plane imports
import { setToast } from "@plane/blocks/toast";
import { EPageAccess } from "@plane/constants";
import { cn, getPageName } from "@plane/utils";
// components
import { ListItem } from "@/components/core/list";
import { BlockItemAction } from "@/components/pages/list/block-item-action";
// hooks
import { usePlatformOS } from "@/hooks/use-platform-os";
import { useAppRouter } from "@/hooks/use-app-router";
// wiki (page tree)
import { WikiTree, createWikiPage, usePageTree, wikiPagePath } from "@/components/wiki/wiki-tree";
// plane web hooks
import type { EPageStoreType } from "@/hooks/store";
import { usePage } from "@/hooks/store";

type TPageListBlock = {
  pageId: string;
  storeType: EPageStoreType;
};

/** keep clicks on the row's buttons from opening the page (the row is a link) */
const stop = (e: React.MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

export const PageListBlock = observer(function PageListBlock(props: TPageListBlock) {
  const { pageId, storeType } = props;
  // refs
  const parentRef = useRef(null);
  // hooks
  const page = usePage({
    pageId,
    storeType,
  });
  const { isMobile } = usePlatformOS();
  const router = useAppRouter();
  const { workspaceSlug, projectId } = useParams();
  const slug = workspaceSlug?.toString();
  const pid = projectId?.toString();
  const { nodes, mutate } = usePageTree(slug, pid);
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  // handle page check
  if (!page) return null;
  // derived values
  const { name, logo_props, getRedirectionLink } = page;
  const childCount = nodes.filter((n) => n.parent_id === pageId).length;
  const canAddInside = !!slug && !!pid && !!page.canCurrentUserEditPage && !page.archived_at;

  const handleAddInside = async (e: React.MouseEvent) => {
    stop(e);
    if (!slug || !pid || isCreating) return;
    setIsCreating(true);
    try {
      const created = await createWikiPage(
        slug,
        pid,
        pageId,
        page.access === EPageAccess.PRIVATE ? EPageAccess.PRIVATE : EPageAccess.PUBLIC
      );
      if (!created?.id) throw new Error("not created");
      await mutate();
      router.push(wikiPagePath(slug, pid, created.id));
    } catch {
      setToast({ type: "error", title: "Page could not be created" });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div>
      <ListItem
        prependTitleElement={
          <span className="flex items-center gap-1">
            <button
              type="button"
              aria-label={isOpen ? "Hide pages inside" : "Show pages inside"}
              className={cn("grid size-5 place-items-center rounded-sm text-tertiary hover:text-primary", {
                invisible: childCount === 0,
              })}
              onClick={(e) => {
                stop(e);
                setIsOpen((v) => !v);
              }}
            >
              <span className={cn("inline-block text-[10px] transition-transform", { "rotate-90": isOpen })}>▶</span>
            </button>
            <span className="grid size-6 shrink-0 place-items-center">
              {logo_props?.in_use ? (
                <Logo logo={logo_props} size={16} type="lucide" />
              ) : (
                <PagesOutline className="size-4 text-tertiary" />
              )}
            </span>
          </span>
        }
        appendTitleElement={
          childCount > 0 || canAddInside ? (
            <span className="flex items-center gap-2">
              {childCount > 0 && (
                <span className="text-body-xs-regular text-tertiary">
                  {childCount} page{childCount === 1 ? "" : "s"} inside
                </span>
              )}
              {canAddInside && (
                <button
                  type="button"
                  title="Add a page inside"
                  aria-label="Add a page inside"
                  disabled={isCreating}
                  onClick={(e) => void handleAddInside(e)}
                  className="hidden size-6 place-items-center rounded-sm text-tertiary group-hover:grid hover:bg-layer-transparent-hover hover:text-primary"
                >
                  +
                </button>
              )}
            </span>
          ) : undefined
        }
        title={getPageName(name)}
        leftElementClassName="gap-2"
        itemLink={getRedirectionLink()}
        actionableItems={<BlockItemAction page={page} parentRef={parentRef} storeType={storeType} />}
        isMobile={isMobile}
        parentRef={parentRef}
      />
      {isOpen && slug && pid && (
        <div className="border-b border-subtle py-1 pl-6">
          <WikiTree workspaceSlug={slug} projectId={pid} rootId={pageId} baseDepth={1} canCreate={canAddInside} />
        </div>
      )}
    </div>
  );
});
