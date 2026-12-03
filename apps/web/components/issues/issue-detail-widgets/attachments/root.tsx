/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React from "react";
import { observer } from "mobx-react";
import { LinkOutline } from "@makeplane/propel/icons";
// plane imports
import { EntityDetailWidgetSection } from "@plane/blocks/entity-detail";
import { useTranslation } from "@plane/i18n";
import type { TIssueServiceType } from "@plane/types";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// local imports
import { IssueLinksActionButton } from "../links/quick-action-button";
import { IssueAttachmentsCollapsibleContent } from "./content";
import { IssueAttachmentActionButton } from "./quick-action-button";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled?: boolean;
  issueServiceType: TIssueServiceType;
};

export const AttachmentsCollapsible = observer(function AttachmentsCollapsible(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled = false, issueServiceType } = props;
  // translation
  const { t } = useTranslation();
  // store hooks
  const {
    openWidgets,
    toggleOpenWidget,
    issue: { getIssueById },
  } = useIssueDetail(issueServiceType);
  // derived values
  const isCollapsibleOpen = openWidgets.includes("attachments");
  const attachmentCount = getIssueById(issueId)?.attachment_count ?? 0;

  return (
    <EntityDetailWidgetSection
      title={t("common.attachments")}
      count={attachmentCount}
      isOpen={isCollapsibleOpen}
      onToggle={() => toggleOpenWidget("attachments")}
      actions={
        !disabled ? (
          <div className="flex items-center gap-1">
            <IssueLinksActionButton
              issueServiceType={issueServiceType}
              disabled={disabled}
              tooltip="Add cloud link"
              customButton={
                <button
                  type="button"
                  aria-label="Add cloud link"
                  className="grid size-6 place-items-center rounded text-tertiary transition-colors hover:bg-layer-1 hover:text-primary"
                >
                  <LinkOutline className="size-4" />
                </button>
              }
            />
            <IssueAttachmentActionButton
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              issueId={issueId}
              disabled={disabled}
              issueServiceType={issueServiceType}
            />
          </div>
        ) : undefined
      }
    >
      <IssueAttachmentsCollapsibleContent
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        issueId={issueId}
        disabled={disabled}
        issueServiceType={issueServiceType}
      />
    </EntityDetailWidgetSection>
  );
});
