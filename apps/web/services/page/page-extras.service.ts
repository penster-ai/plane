/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type { TIssueComment, TPageVersion } from "@plane/types";
import { APIService } from "@/services/api.service";

/** A page discussion comment, shaped like a work item comment so Plane's comment UI can render it. */
export type TPageComment = TIssueComment & { page: string; reactions: Record<string, string[]> };

/** Page discussion + named versions (Penster fork). */
export class PageExtrasService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private base(workspaceSlug: string, projectId: string, pageId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}/pages/${pageId}`;
  }

  async listComments(workspaceSlug: string, projectId: string, pageId: string): Promise<TPageComment[]> {
    return this.get(`${this.base(workspaceSlug, projectId, pageId)}/comments/`)
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async createComment(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    data: Partial<TIssueComment>
  ): Promise<TPageComment> {
    return this.post(`${this.base(workspaceSlug, projectId, pageId)}/comments/`, data)
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async updateComment(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    commentId: string,
    data: Partial<TIssueComment>
  ): Promise<TPageComment> {
    return this.patch(`${this.base(workspaceSlug, projectId, pageId)}/comments/${commentId}/`, data)
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async deleteComment(workspaceSlug: string, projectId: string, pageId: string, commentId: string): Promise<void> {
    return this.delete(`${this.base(workspaceSlug, projectId, pageId)}/comments/${commentId}/`)
      .then(() => undefined)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async reactToComment(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    commentId: string,
    reaction: string,
    action: "add" | "remove"
  ): Promise<{ reactions: Record<string, string[]> }> {
    return this.post(`${this.base(workspaceSlug, projectId, pageId)}/comments/${commentId}/reactions/`, {
      reaction,
      action,
    })
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async saveVersion(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    data: { label: string; description_html?: string; description_binary?: string }
  ): Promise<TPageVersion> {
    return this.post(`${this.base(workspaceSlug, projectId, pageId)}/versions/save/`, data)
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async labelVersion(
    workspaceSlug: string,
    projectId: string,
    pageId: string,
    versionId: string,
    label: string
  ): Promise<TPageVersion> {
    return this.patch(`${this.base(workspaceSlug, projectId, pageId)}/versions/${versionId}/label/`, { label })
      .then((r) => r?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }
}
