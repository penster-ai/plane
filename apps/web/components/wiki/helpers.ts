/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { sortBy } from "lodash-es";
import type { TPageTreeNode } from "@/services/page/page-tree.service";

/** The workspace Wiki is backed by the project with this identifier. */
export const WIKI_PROJECT_IDENTIFIER = "WIKI";

export const isWikiProject = (project: { identifier?: string | null } | undefined | null) =>
  project?.identifier?.toUpperCase() === WIKI_PROJECT_IDENTIFIER;

/**
 * The workspace HRMS is backed by the project with this identifier. It is a restricted project: only its members
 * see it (workspace admins included), and only its admins can add people (Settings > Members).
 */
export const HRMS_PROJECT_IDENTIFIER = "HRMS";

export const isHrmsProject = (project: { identifier?: string | null } | undefined | null) =>
  project?.identifier?.toUpperCase() === HRMS_PROJECT_IDENTIFIER;

/** Projects with their own sidebar section instead of an entry in the projects list. */
export const hasOwnSidebarSection = (project: { identifier?: string | null } | undefined | null) =>
  isWikiProject(project) || isHrmsProject(project);

export type TWikiTreeItem = TPageTreeNode & { children: TWikiTreeItem[] };

/** Flat nodes -> sorted tree. */
export const buildTree = (nodes: TPageTreeNode[]): TWikiTreeItem[] => {
  const byId = new Map<string, TWikiTreeItem>(nodes.map((n) => [n.id, { ...n, children: [] }]));
  const roots: TWikiTreeItem[] = [];
  for (const item of byId.values()) {
    const parent = item.parent_id ? byId.get(item.parent_id) : undefined;
    if (parent) parent.children.push(item);
    else roots.push(item);
  }
  // the items are fresh copies made above, so sorting their children in place is safe
  const sort = (items: TWikiTreeItem[]): TWikiTreeItem[] => {
    const sorted = sortBy(items, [(i) => i.sort_order, (i) => (i.name ?? "").toLowerCase()]);
    for (const item of sorted) item.children = sort(item.children);
    return sorted;
  };
  return sort(roots);
};

/** Ids of the page's ancestors, nearest first. */
export const ancestorIds = (nodes: TPageTreeNode[], pageId: string | undefined): string[] => {
  const parentOf = new Map(nodes.map((n) => [n.id, n.parent_id]));
  const out: string[] = [];
  let current = pageId ? parentOf.get(pageId) : null;
  while (current && !out.includes(current)) {
    out.push(current);
    current = parentOf.get(current) ?? null;
  }
  return out;
};

/** True if `candidateId` is `pageId` or one of its descendants (dropping there would create a cycle). */
export const isSelfOrDescendant = (nodes: TPageTreeNode[], pageId: string, candidateId: string | null): boolean => {
  if (!candidateId) return false;
  return candidateId === pageId || ancestorIds(nodes, candidateId).includes(pageId);
};

/** sort_order for a page dropped between two siblings (either may be missing). */
export const sortOrderBetween = (before?: number, after?: number): number => {
  if (before === undefined && after === undefined) return 65535;
  if (before === undefined) return (after as number) - 10000;
  if (after === undefined) return before + 10000;
  return (before + after) / 2;
};
