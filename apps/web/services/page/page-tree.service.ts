/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
// services
import { APIService } from "@/services/api.service";

export type TPageTreeNode = {
  id: string;
  name: string | null;
  parent_id: string | null;
  sort_order: number;
  access: number;
  owned_by_id: string;
  logo_props: Record<string, unknown> | null;
  is_locked: boolean;
};

/** Nested pages of a project (used by the workspace Wiki). */
export class PageTreeService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async fetchTree(workspaceSlug: string, projectId: string): Promise<TPageTreeNode[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/pages-tree/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async move(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    data: { parent_id: string | null; sort_order?: number }
  ): Promise<TPageTreeNode> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/pages/${pageId}/tree-move/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Deletes the page only if it is still blank (no title, no content, no sub-pages) and yours. */
  async discardIfEmpty(workspaceSlug: string, projectId: string, pageId: string): Promise<{ discarded: boolean }> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/pages/${pageId}/discard-if-empty/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
