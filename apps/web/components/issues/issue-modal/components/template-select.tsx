/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@makeplane/propel/components/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import type { TIssue } from "@plane/types";
// hooks
import { useIssueModal } from "@/hooks/context/use-issue-modal";
import { useLabel } from "@/hooks/store/use-label";
// local imports
import { findTemplateLabel, listWorkItemTemplates } from "../work-item-templates";

type Props = {
  workspaceSlug: string;
  projectId: string | null | undefined;
  disabled?: boolean;
};

/**
 * "Use template" in the create work item dialog. Lists the project's work items labelled "template".
 * Hidden when the project has no templates.
 */
export const IssueTemplateSelect = observer(function IssueTemplateSelect(props: Props) {
  const { workspaceSlug, projectId, disabled = false } = props;
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<TIssue[]>([]);
  const { workItemTemplateId, selectWorkItemTemplate, isApplyingTemplate } = useIssueModal();
  const { getProjectLabels, fetchProjectLabels } = useLabel();

  const loadedLabels = projectId ? getProjectLabels(projectId) : undefined;
  const templateLabelId = findTemplateLabel(loadedLabels)?.id;

  useEffect(() => {
    if (workspaceSlug && projectId && !loadedLabels) void fetchProjectLabels(workspaceSlug, projectId);
  }, [workspaceSlug, projectId, loadedLabels, fetchProjectLabels]);

  useEffect(() => {
    let cancelled = false;
    setTemplates([]);
    if (!workspaceSlug || !projectId || !templateLabelId) return;
    listWorkItemTemplates(workspaceSlug, projectId, templateLabelId)
      .then((items) => !cancelled && setTemplates(items))
      .catch(() => !cancelled && setTemplates([]));
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectId, templateLabelId]);

  if (!selectWorkItemTemplate || !projectId || templates.length === 0) return null;

  const selected = templates.find((item) => item.id === workItemTemplateId);
  const label = isApplyingTemplate
    ? t("common.work_item_templates.applying")
    : selected
      ? selected.name
      : t("common.work_item_templates.use_template");

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant={selected ? "secondary" : "tertiary"}
            size="sm"
            stretch="auto"
            label={label}
            disabled={disabled || isApplyingTemplate}
            loading={isApplyingTemplate}
          />
        }
      />
      <MenuContent side="bottom" align="start">
        {templates.map((template) => (
          <MenuItem
            key={template.id}
            label={template.name}
            secondaryText={template.sub_issues_count ? `${template.sub_issues_count} sub-items` : undefined}
            selected={template.id === workItemTemplateId}
            onClick={() => selectWorkItemTemplate(projectId, template.id)}
          />
        ))}
        {selected && (
          <>
            <MenuSeparator />
            <MenuItem
              label={t("common.work_item_templates.clear")}
              onClick={() => selectWorkItemTemplate(null, null)}
            />
          </>
        )}
      </MenuContent>
    </Menu>
  );
});
