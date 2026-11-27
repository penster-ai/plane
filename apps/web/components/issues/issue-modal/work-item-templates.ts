/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Work item templates (Penster fork).
// A template is an ordinary work item labelled "template". Applying it copies its title, description,
// labels, priority, assignees and estimate into the create form; its sub-items are recreated under the
// new work item once it is saved. Editing a template is just editing that work item.
import { sortBy } from "lodash-es";
import type { IIssueLabel, TIssue, TIssueResponseResults } from "@plane/types";
// services
import { IssueService } from "@/services/issue/issue.service";

export const TEMPLATE_LABEL_NAME = "template";
const issueService = new IssueService();

export const findTemplateLabel = (labels: IIssueLabel[] | undefined) =>
  labels?.find((label) => label.name.trim().toLowerCase() === TEMPLATE_LABEL_NAME);

const flatten = (results: TIssueResponseResults | TIssue[] | Record<string, unknown> | undefined): TIssue[] => {
  if (!results) return [];
  if (Array.isArray(results)) return results as TIssue[];
  // grouped responses: { group: { results: TIssue[] } } or { group: TIssue[] }
  return Object.values(results).flatMap((group) => {
    if (Array.isArray(group)) return group as TIssue[];
    const inner = (group as { results?: unknown })?.results;
    return Array.isArray(inner) ? (inner as TIssue[]) : [];
  });
};

/** Templates of a project: its non-archived work items carrying the template label, sorted by name. */
export const listWorkItemTemplates = async (
  workspaceSlug: string,
  projectId: string,
  templateLabelId: string
): Promise<TIssue[]> => {
  const response = await issueService.getIssues(workspaceSlug, projectId, {
    labels: templateLabelId,
    per_page: "100",
    cursor: "100:0:0",
  } as never);
  const templates = flatten(response?.results).filter(
    (issue) => !issue.parent_id && (issue.label_ids ?? []).includes(templateLabelId)
  );
  return sortBy(templates, (issue) => (issue.name ?? "").toLowerCase());
};

/** The fields a template contributes to a new work item. The template label itself is not copied. */
export const templateFields = (template: TIssue, templateLabelId: string | undefined): Partial<TIssue> => ({
  name: template.name ?? "",
  description_html: template.description_html || "<p></p>",
  label_ids: (template.label_ids ?? []).filter((id) => id !== templateLabelId),
  priority: template.priority ?? "none",
  assignee_ids: template.assignee_ids ?? [],
  estimate_point: template.estimate_point ?? null,
});

export const fetchWorkItemTemplate = (workspaceSlug: string, projectId: string, templateId: string) =>
  issueService.retrieve(workspaceSlug, projectId, templateId);

/** Full details (incl. description) of a template's sub-items, in their sort order. */
export const fetchTemplateSubItems = async (
  workspaceSlug: string,
  projectId: string,
  templateId: string
): Promise<TIssue[]> => {
  const response = await issueService.subIssues(workspaceSlug, projectId, templateId);
  const subItems = sortBy(
    flatten(response?.sub_issues as TIssue[] | Record<string, unknown>),
    (item) => item.sort_order ?? 0
  );
  return Promise.all(
    subItems.map((item) => issueService.retrieve(workspaceSlug, item.project_id ?? projectId, item.id))
  );
};

/** Recreates the template's sub-items under the new work item. Returns how many were created. */
export const createSubItemsFromTemplate = async (
  workspaceSlug: string,
  projectId: string,
  parentId: string,
  subItems: TIssue[],
  templateLabelId: string | undefined
): Promise<number> => {
  let created = 0;
  for (const item of subItems) {
    // oxlint-disable-next-line no-await-in-loop -- keep the template's order
    await issueService.createIssue(workspaceSlug, projectId, {
      ...templateFields(item, templateLabelId),
      parent_id: parentId,
    });
    created += 1;
  }
  return created;
};
