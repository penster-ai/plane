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
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { Collapsible } from "@makeplane/propel/components/collapsible";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { AddOutline, PagesOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import useLocalStorage from "@/hooks/use-local-storage";
// local imports
import { isWikiProject } from "./helpers";
import { WikiTree, createWikiPage, wikiPagePath, wikiTreeKey } from "./wiki-tree";

/** Collapsible "Wiki" section in the workspace sidebar with the Wiki's page tree. */
export const SidebarWikiSection = observer(function SidebarWikiSection() {
  const { workspaceSlug, projectId: routeProjectId, pageId } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const router = useAppRouter();
  const { workspaceProjectIds, getProjectById } = useProject();
  const { allowPermissions, getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const { setValue: setOpen, storedValue } = useLocalStorage<boolean>("is_wiki_menu_open", true);
  const [isCreating, setIsCreating] = useState(false);

  const isMemberOrAdmin = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.WORKSPACE,
    slug
  );
  const wiki = (workspaceProjectIds ?? []).map((id) => getProjectById(id)).find((p) => isWikiProject(p));
  if (!isMemberOrAdmin || !wiki) return null;

  const role = getProjectRoleByWorkspaceSlugAndProjectId(slug, wiki.id);
  const isJoined = !!role;
  const canCreate = !!role && role >= EUserPermissions.MEMBER;
  const activePageId = routeProjectId?.toString() === wiki.id ? pageId?.toString() : undefined;

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const page = await createWikiPage(slug, wiki.id, null);
      await mutate(wikiTreeKey(wiki.id));
      if (page?.id) router.push(wikiPagePath(slug, wiki.id, page.id));
    } catch {
      setToast({ type: "error", title: "Page could not be created" });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Collapsible
      render={<div className="group/wiki-section" />}
      placement="sidebar"
      open={!!storedValue}
      onOpenChange={setOpen}
      trigger={<span className="text-body-xs-semibold whitespace-nowrap text-tertiary">Wiki</span>}
      trailing={
        canCreate ? (
          <span className="hidden text-placeholder group-focus-within/wiki-section:inline-flex group-hover/wiki-section:inline-flex">
            <Tooltip label="New wiki page">
              <IconButton
                variant="ghost"
                size="xs"
                showTooltip={false}
                icon={<Icon icon={AddOutline} />}
                disabled={isCreating}
                onClick={() => void handleCreate()}
                aria-label="New wiki page"
              />
            </Tooltip>
          </span>
        ) : null
      }
    >
      <div className="mt-0.5">
        {isJoined ? (
          <WikiTree workspaceSlug={slug} projectId={wiki.id} activePageId={activePageId} canCreate={canCreate} />
        ) : (
          // first visit: /wiki joins the user to the Wiki project, then opens it
          <Link
            href={`/${slug}/wiki`}
            className="flex h-7 items-center gap-1.5 rounded-md px-2 text-body-xs-medium text-secondary hover:bg-layer-transparent-hover"
          >
            <Icon icon={PagesOutline} />
            Open the wiki
          </Link>
        )}
      </div>
    </Collapsible>
  );
});
