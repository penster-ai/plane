/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { useRef, useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { DEFAULT_WORK_ITEM_FORM_VALUES } from "@plane/constants";
import { setToast } from "@plane/blocks/toast";
import type { ISearchIssueResponse, TIssue } from "@plane/types";
// components
import { IssueModalContext } from "@/components/issues/issue-modal/context";
import type {
  TCreateSubWorkItemProps,
  THandleTemplateChangeProps,
} from "@/components/issues/issue-modal/context/issue-modal-context";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useLabel } from "@/hooks/store/use-label";
import { useUser } from "@/hooks/store/user/user-user";
// local imports
import {
  createSubItemsFromTemplate,
  fetchTemplateSubItems,
  fetchWorkItemTemplate,
  findTemplateLabel,
  templateFields,
} from "./work-item-templates";

export type TIssueModalProviderProps = {
  templateId?: string;
  dataForPreload?: Partial<TIssue>;
  allowedProjectIds?: string[];
  children: React.ReactNode;
};

export const IssueModalProvider = observer(function IssueModalProvider(props: TIssueModalProviderProps) {
  const { children, allowedProjectIds, dataForPreload } = props;
  // states
  const [selectedParentIssue, setSelectedParentIssue] = useState<ISearchIssueResponse | null>(null);
  const [workItemTemplateId, setWorkItemTemplateId] = useState<string | null>(null);
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);
  // the project of the selected template and its sub-items, kept for when the work item is created
  const templateProjectIdRef = useRef<string | null>(null);
  const templateSubItemsRef = useRef<TIssue[]>([]);
  // store hooks
  const { projectsWithCreatePermissions } = useUser();
  const { getProjectLabels, fetchProjectLabels } = useLabel();
  const { fetchSubIssues } = useIssueDetail();
  // derived values
  const projectIdsWithCreatePermissions = Object.keys(projectsWithCreatePermissions ?? {});

  const getTemplateLabelId = async (workspaceSlug: string, projectId: string) =>
    findTemplateLabel(getProjectLabels(projectId) ?? (await fetchProjectLabels(workspaceSlug, projectId)))?.id;

  const selectWorkItemTemplate = (projectId: string | null, templateId: string | null) => {
    templateProjectIdRef.current = projectId;
    templateSubItemsRef.current = [];
    setWorkItemTemplateId(templateId);
  };

  const handleTemplateChange = async ({ workspaceSlug, reset, editorRef }: THandleTemplateChangeProps) => {
    const projectId = templateProjectIdRef.current;
    if (!workItemTemplateId || !projectId) return;
    setIsApplyingTemplate(true);
    try {
      const [template, subItems, templateLabelId] = await Promise.all([
        fetchWorkItemTemplate(workspaceSlug, projectId, workItemTemplateId),
        fetchTemplateSubItems(workspaceSlug, projectId, workItemTemplateId),
        getTemplateLabelId(workspaceSlug, projectId),
      ]);
      templateSubItemsRef.current = subItems;
      const fields = templateFields(template, templateLabelId);
      reset({
        ...DEFAULT_WORK_ITEM_FORM_VALUES,
        // keep what the modal was opened with (current cycle / module / parent)
        cycle_id: dataForPreload?.cycle_id ?? null,
        module_ids: dataForPreload?.module_ids ?? null,
        parent_id: dataForPreload?.parent_id ?? null,
        project_id: projectId,
        ...fields,
      });
      editorRef.current?.setEditorValue(fields.description_html ?? "<p></p>");
    } catch {
      setToast({ type: "error", title: "Template could not be applied" });
      setWorkItemTemplateId(null);
    } finally {
      setIsApplyingTemplate(false);
    }
  };

  const handleCreateSubWorkItem = async ({ workspaceSlug, projectId, parentId }: TCreateSubWorkItemProps) => {
    const subItems = templateSubItemsRef.current;
    if (!workItemTemplateId || !subItems.length) return;
    try {
      const templateLabelId = await getTemplateLabelId(workspaceSlug, projectId);
      const count = await createSubItemsFromTemplate(workspaceSlug, projectId, parentId, subItems, templateLabelId);
      await fetchSubIssues(workspaceSlug, projectId, parentId).catch(() => undefined);
      setToast({ type: "success", title: `Added ${count} sub-items from the template` });
    } catch {
      setToast({ type: "error", title: "Some sub-items from the template could not be created" });
    }
  };

  return (
    <IssueModalContext.Provider
      // oxlint-disable-next-line react/jsx-no-constructed-context-values
      value={{
        allowedProjectIds: allowedProjectIds ?? projectIdsWithCreatePermissions,
        workItemTemplateId,
        setWorkItemTemplateId,
        selectWorkItemTemplate,
        isApplyingTemplate,
        setIsApplyingTemplate,
        selectedParentIssue,
        setSelectedParentIssue,
        issuePropertyValues: {},
        setIssuePropertyValues: () => {},
        issuePropertyValueErrors: {},
        setIssuePropertyValueErrors: () => {},
        getIssueTypeIdOnProjectChange: () => null,
        getActiveAdditionalPropertiesLength: () => 0,
        handlePropertyValuesValidation: () => true,
        handleCreateUpdatePropertyValues: () => Promise.resolve(),
        handleProjectEntitiesFetch: () => Promise.resolve(),
        handleTemplateChange,
        handleConvert: () => Promise.resolve(),
        handleCreateSubWorkItem,
      }}
    >
      {children}
    </IssueModalContext.Provider>
  );
});
