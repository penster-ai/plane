/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { mutate } from "swr";
// plane imports
import { EUserPermissions } from "@plane/constants";
import { Collapsible } from "@makeplane/propel/components/collapsible";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { AddOutline, MembersOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import useLocalStorage from "@/hooks/use-local-storage";
// local imports
import { isHrmsProject } from "./helpers";
import { WikiTree, createWikiPage, wikiPagePath, wikiTreeKey } from "./wiki-tree";

/**
 * Collapsible "HRMS" section in the workspace sidebar: the page tree of the restricted HRMS project.
 * It only appears for members of that project; the server hides the project from everyone else.
 */
export const SidebarHrmsSection = observer(function SidebarHrmsSection() {
  const { workspaceSlug, projectId: routeProjectId, pageId } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const router = useAppRouter();
  const { workspaceProjectIds, getProjectById } = useProject();
  const { getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const { setValue: setOpen, storedValue } = useLocalStorage<boolean>("is_hrms_menu_open", true);
  const [isCreating, setIsCreating] = useState(false);

  const hrms = (workspaceProjectIds ?? []).map((id) => getProjectById(id)).find((p) => isHrmsProject(p));
  const role = hrms ? getProjectRoleByWorkspaceSlugAndProjectId(slug, hrms.id) : undefined;
  if (!hrms || !role) return null;

  const canCreate = role >= EUserPermissions.MEMBER;
  const isAdmin = role >= EUserPermissions.ADMIN;
  const activePageId = routeProjectId?.toString() === hrms.id ? pageId?.toString() : undefined;

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const page = await createWikiPage(slug, hrms.id, null);
      await mutate(wikiTreeKey(hrms.id));
      if (page?.id) router.push(wikiPagePath(slug, hrms.id, page.id));
    } catch {
      setToast({ type: "error", title: "Page could not be created" });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Collapsible
      render={<div className="group/hrms-section" />}
      placement="sidebar"
      open={!!storedValue}
      onOpenChange={setOpen}
      trigger={<span className="text-body-xs-semibold whitespace-nowrap text-tertiary">HRMS</span>}
      trailing={
        <span className="hidden items-center text-placeholder group-focus-within/hrms-section:inline-flex group-hover/hrms-section:inline-flex">
          {isAdmin && (
            <Tooltip label="Who can see HRMS">
              <Link
                href={`/${slug}/settings/projects/${hrms.id}/members`}
                aria-label="Who can see HRMS"
                className="grid size-5 place-items-center rounded-sm hover:bg-layer-transparent-hover"
              >
                <Icon icon={MembersOutline} />
              </Link>
            </Tooltip>
          )}
          {canCreate && (
            <Tooltip label="New HRMS page">
              <IconButton
                variant="ghost"
                size="xs"
                showTooltip={false}
                icon={<Icon icon={AddOutline} />}
                disabled={isCreating}
                onClick={() => void handleCreate()}
                aria-label="New HRMS page"
              />
            </Tooltip>
          )}
        </span>
      }
    >
      <div className="mt-0.5">
        <WikiTree workspaceSlug={slug} projectId={hrms.id} activePageId={activePageId} canCreate={canCreate} />
      </div>
    </Collapsible>
  );
});
