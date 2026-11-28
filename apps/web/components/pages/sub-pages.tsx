/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { sortBy } from "lodash-es";
import { PagesOutline } from "@makeplane/propel/icons";
import { Logo } from "@plane/blocks/emoji-icon-picker";
import { setToast } from "@plane/blocks/toast";
import { EPageAccess } from "@plane/constants";
import type { TLogoProps } from "@plane/types";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useAppRouter } from "@/hooks/use-app-router";
// components
import { createWikiPage, usePageTree, wikiPagePath } from "@/components/wiki/wiki-tree";

type Props = {
  workspaceSlug: string;
  projectId: string;
  pageId: string;
  pageAccess?: EPageAccess;
  canCreate: boolean;
  className?: string;
};

/** "Pages inside" list at the bottom of a page: links to its sub-pages, and + to add one. */
export const SubPagesPanel = observer(function SubPagesPanel(props: Props) {
  const { workspaceSlug, projectId, pageId, pageAccess, canCreate, className } = props;
  const router = useAppRouter();
  const { getPageById } = usePageStore(EPageStoreType.PROJECT);
  const { nodes, mutate, isLoaded } = usePageTree(workspaceSlug, projectId);
  const [isCreating, setIsCreating] = useState(false);

  const children = useMemo(
    () =>
      sortBy(
        nodes.filter((n) => n.parent_id === pageId),
        [(n) => n.sort_order, (n) => (n.name ?? "").toLowerCase()]
      ),
    [nodes, pageId]
  );
  const grandChildCount = (id: string) => nodes.filter((n) => n.parent_id === id).length;

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const page = await createWikiPage(
        workspaceSlug,
        projectId,
        pageId,
        pageAccess === EPageAccess.PRIVATE ? EPageAccess.PRIVATE : EPageAccess.PUBLIC
      );
      if (!page?.id) throw new Error("not created");
      await mutate();
      router.push(wikiPagePath(workspaceSlug, projectId, page.id));
    } catch {
      setToast({ type: "error", title: "Page could not be created" });
    } finally {
      setIsCreating(false);
    }
  };

  if (!isLoaded || (children.length === 0 && !canCreate)) return null;

  return (
    <section className={className} aria-label="Pages inside this page">
      {children.length > 0 && (
        <>
          <h3 className="mb-2 text-body-xs-semibold tracking-wide text-tertiary uppercase">Pages inside</h3>
          <div className="flex flex-col gap-1">
            {children.map((child) => {
              const live = getPageById(child.id);
              const name = live?.name ?? child.name;
              const logo = live?.logo_props ?? (child.logo_props as TLogoProps | null);
              const count = grandChildCount(child.id);
              return (
                <Link
                  key={child.id}
                  href={wikiPagePath(workspaceSlug, projectId, child.id)}
                  className="flex items-center gap-2 rounded-md border border-subtle px-3 py-2 text-body-sm-medium text-primary hover:bg-layer-transparent-hover"
                >
                  <span className="grid size-5 flex-shrink-0 place-items-center">
                    {logo?.in_use ? (
                      <Logo logo={logo} size={16} type="lucide" />
                    ) : (
                      <PagesOutline className="size-4 text-tertiary" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{name || "Untitled"}</span>
                  {child.access === EPageAccess.PRIVATE && <span title="Private">🔒</span>}
                  {count > 0 && (
                    <span className="text-body-xs-regular text-tertiary">
                      {count} page{count === 1 ? "" : "s"}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </>
      )}
      {canCreate && (
        <button
          type="button"
          disabled={isCreating}
          onClick={() => void handleCreate()}
          className="mt-2 rounded-md px-2 py-1 text-body-xs-medium text-tertiary hover:bg-layer-transparent-hover hover:text-primary disabled:opacity-50"
        >
          + Add a page inside
        </button>
      )}
    </section>
  );
});
