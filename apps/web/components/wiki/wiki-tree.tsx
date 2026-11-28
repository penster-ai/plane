/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { sortBy } from "lodash-es";
import useSWR from "swr";
// plane imports
import { EPageAccess } from "@plane/constants";
import { setToast } from "@plane/blocks/toast";
import type { TPage } from "@plane/types";
import { cn } from "@plane/utils";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useAppRouter } from "@/hooks/use-app-router";
// services
import { ProjectPageService } from "@/services/page";
import { PageTreeService } from "@/services/page/page-tree.service";
import type { TPageTreeNode } from "@/services/page/page-tree.service";
// local imports
import type { TWikiTreeItem } from "./helpers";
import { ancestorIds, buildTree, isSelfOrDescendant, sortOrderBetween } from "./helpers";

const pageTreeService = new PageTreeService();
const projectPageService = new ProjectPageService();

export const wikiTreeKey = (projectId: string) => `WIKI_TREE_${projectId}`;

/** Creates a page in a project (optionally inside another page; a sub-page keeps its parent's access). */
export const createWikiPage = (
  workspaceSlug: string,
  projectId: string,
  parentId: string | null,
  access: EPageAccess = EPageAccess.PUBLIC
) =>
  projectPageService.create(workspaceSlug, projectId, {
    access,
    parent: parentId,
  } as Partial<TPage>);

/** The project's page hierarchy, shared (one request) by the sidebar, the pages list and the "Pages inside" panel. */
export const usePageTree = (workspaceSlug: string | undefined, projectId: string | undefined) => {
  const { data, mutate } = useSWR(
    workspaceSlug && projectId ? wikiTreeKey(projectId) : null,
    () => pageTreeService.fetchTree(workspaceSlug as string, projectId as string),
    { refreshInterval: 30000, revalidateOnFocus: true }
  );
  return { nodes: data ?? [], mutate, isLoaded: data !== undefined };
};

export const wikiPagePath = (workspaceSlug: string, projectId: string, pageId: string) =>
  `/${workspaceSlug}/projects/${projectId}/pages/${pageId}`;
const EXPANDED_KEY = "penster_wiki_expanded";

type TDropTarget = { id: string | null; position: "before" | "inside" | "after" } | null;

const readExpanded = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(EXPANDED_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
};

const writeExpanded = (ids: string[]) => {
  try {
    window.localStorage.setItem(EXPANDED_KEY, JSON.stringify(ids));
  } catch {
    // storage unavailable (private window): expansion just isn't remembered
  }
};

type Props = {
  workspaceSlug: string;
  projectId: string;
  activePageId?: string;
  canCreate: boolean;
  /** show only the pages inside this page (pages list rows) */
  rootId?: string;
  /** indent of the first level */
  baseDepth?: number;
};

const findItem = (items: TWikiTreeItem[], id: string): TWikiTreeItem | undefined => {
  for (const item of items) {
    if (item.id === id) return item;
    const found = findItem(item.children, id);
    if (found) return found;
  }
  return undefined;
};

/** Folder tree of the workspace Wiki (sidebar): pages inside pages, drag to move, + to add a sub-page. */
export const WikiTree = observer(function WikiTree(props: Props) {
  const { workspaceSlug, projectId, activePageId, canCreate, rootId, baseDepth = 0 } = props;
  const router = useAppRouter();
  const { getPageById } = usePageStore(EPageStoreType.PROJECT);
  const [expanded, setExpanded] = useState<string[]>(() => readExpanded());
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<TDropTarget>(null);
  const [isCreating, setIsCreating] = useState(false);

  const { nodes, mutate } = usePageTree(workspaceSlug, projectId);
  const tree = useMemo(() => {
    const all = buildTree(nodes);
    return rootId ? (findItem(all, rootId)?.children ?? []) : all;
  }, [nodes, rootId]);

  // refresh when the open page changes (new pages, renames) and reveal it in the tree
  useEffect(() => {
    void mutate();
  }, [activePageId, mutate]);
  useEffect(() => {
    const ancestors = ancestorIds(nodes, activePageId);
    if (ancestors.some((id) => !expanded.includes(id))) {
      const next = Array.from(new Set([...expanded, ...ancestors]));
      setExpanded(next);
      writeExpanded(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePageId, nodes]);

  const toggle = (id: string) => {
    const next = expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id];
    setExpanded(next);
    writeExpanded(next);
  };

  const pagePath = (id: string) => wikiPagePath(workspaceSlug, projectId, id);

  const handleCreate = async (parentId: string | null) => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const parentAccess = nodes.find((n) => n.id === parentId)?.access;
      const page = await createWikiPage(
        workspaceSlug,
        projectId,
        parentId,
        parentAccess === EPageAccess.PRIVATE ? EPageAccess.PRIVATE : EPageAccess.PUBLIC
      );
      if (!page?.id) throw new Error("not created");
      if (parentId && !expanded.includes(parentId)) toggle(parentId);
      await mutate();
      router.push(pagePath(page.id));
    } catch {
      setToast({ type: "error", title: "Page could not be created" });
    } finally {
      setIsCreating(false);
    }
  };

  const siblingsOf = useCallback(
    (parentId: string | null) =>
      sortBy(
        nodes.filter((n) => n.parent_id === parentId),
        (n) => n.sort_order
      ),
    [nodes]
  );

  const handleDrop = async (target: TDropTarget) => {
    const moving = dragId;
    setDragId(null);
    setDropTarget(null);
    if (!moving || !target) return;
    const targetNode = target.id ? nodes.find((n) => n.id === target.id) : undefined;
    let parentId: string | null;
    let sortOrder: number | undefined;
    if (!target.id) {
      parentId = null; // root drop zone: last top-level page
    } else if (target.position === "inside") {
      parentId = target.id;
    } else {
      parentId = targetNode?.parent_id ?? null;
      const siblings = siblingsOf(parentId).filter((n) => n.id !== moving);
      const index = siblings.findIndex((n) => n.id === target.id);
      const before = target.position === "before" ? siblings[index - 1] : siblings[index];
      const after = target.position === "before" ? siblings[index] : siblings[index + 1];
      sortOrder = sortOrderBetween(before?.sort_order, after?.sort_order);
    }
    if (isSelfOrDescendant(nodes, moving, parentId)) {
      setToast({ type: "error", title: "A page cannot be moved inside itself" });
      return;
    }
    // optimistic update
    // copy-on-write: SWR data must not be mutated in place
    // oxlint-disable-next-line no-map-spread
    const optimistic: TPageTreeNode[] = nodes.map((n) =>
      n.id === moving ? { ...n, parent_id: parentId, sort_order: sortOrder ?? Number.MAX_SAFE_INTEGER } : n
    );
    await mutate(optimistic, { revalidate: false });
    try {
      await pageTreeService.move(workspaceSlug, projectId, moving, { parent_id: parentId, sort_order: sortOrder });
      if (parentId && !expanded.includes(parentId)) toggle(parentId);
    } catch (error: unknown) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "Page could not be moved" });
    } finally {
      await mutate();
    }
  };

  const onRowDragOver = (event: React.DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId || dragId === id) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const y = (event.clientY - rect.top) / rect.height;
    const position = y < 0.25 ? "before" : y > 0.75 ? "after" : "inside";
    if (dropTarget?.id !== id || dropTarget.position !== position) setDropTarget({ id, position });
  };

  const renderItem = (item: TWikiTreeItem, depth: number) => {
    const isOpen = expanded.includes(item.id);
    const isActive = item.id === activePageId;
    const name = getPageById(item.id)?.name ?? item.name;
    const target = dropTarget?.id === item.id ? dropTarget.position : null;
    return (
      <div key={item.id}>
        <div
          draggable
          onDragStart={(e) => {
            setDragId(item.id);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            setDragId(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => onRowDragOver(e, item.id)}
          onDragLeave={() => dropTarget?.id === item.id && setDropTarget(null)}
          onDrop={(e) => {
            e.preventDefault();
            void handleDrop(dropTarget);
          }}
          className={cn(
            "group relative flex h-7 items-center gap-1.5 rounded-md pr-1 text-body-xs-medium text-secondary hover:bg-layer-transparent-hover",
            {
              "bg-layer-transparent-active text-primary": isActive,
              "outline outline-1 outline-accent-strong": target === "inside",
              "opacity-50": dragId === item.id,
            }
          )}
          style={{ paddingLeft: 4 + (baseDepth + depth) * 14 }}
        >
          {target === "before" && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent-primary" />}
          {target === "after" && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-primary" />}
          <button
            type="button"
            aria-label={isOpen ? "Collapse" : "Expand"}
            className={cn("grid size-4 flex-shrink-0 place-items-center rounded-sm text-tertiary hover:text-primary", {
              invisible: item.children.length === 0,
            })}
            onClick={() => toggle(item.id)}
          >
            <span className={cn("inline-block text-[10px] transition-transform", { "rotate-90": isOpen })}>▶</span>
          </button>
          <Link href={pagePath(item.id)} className="min-w-0 flex-1 truncate" title={name || "Untitled"}>
            {item.access === 1 ? "🔒 " : ""}
            {name || "Untitled"}
          </Link>
          {canCreate && (
            <button
              type="button"
              aria-label="Add a page inside"
              title="Add a page inside"
              className="hidden size-5 flex-shrink-0 place-items-center rounded-sm text-tertiary group-hover:grid hover:bg-layer-transparent-hover hover:text-primary"
              onClick={() => void handleCreate(item.id)}
            >
              +
            </button>
          )}
        </div>
        {isOpen && item.children.map((child) => renderItem(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-px">
      {tree.length === 0 && rootId ? null : tree.length === 0 ? (
        <p className="px-2 py-1.5 text-body-xs-regular text-tertiary">
          No pages yet. Use + to create one, then + on a page to put pages inside it.
        </p>
      ) : (
        tree.map((item) => renderItem(item, 0))
      )}
      {dragId && !rootId && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (dropTarget?.id !== null) setDropTarget({ id: null, position: "inside" });
          }}
          onDrop={(e) => {
            e.preventDefault();
            void handleDrop({ id: null, position: "inside" });
          }}
          className={cn(
            "mt-2 rounded-sm border border-dashed border-subtle px-2 py-2 text-center text-body-xs-regular text-tertiary",
            { "border-accent-strong text-primary": dropTarget?.id === null }
          )}
        >
          Move to top level
        </div>
      )}
    </div>
  );
});
