/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
// components
import { LogoSpinner } from "@/components/common/logo-spinner";
import { PageHead } from "@/components/core/page-title";
import { WIKI_PROJECT_IDENTIFIER, isWikiProject } from "@/components/wiki/helpers";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import type { Route } from "./+types/page";

/**
 * Entry point of the workspace Wiki. The Wiki is the project with identifier WIKI; every workspace member
 * (not guests) joins it automatically the first time they open the Wiki.
 */
function WikiEntryPage({ params }: Route.ComponentProps) {
  const { workspaceSlug } = params;
  const router = useAppRouter();
  const { workspaceProjectIds, getProjectById, loader } = useProject();
  const { joinProject, getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const [error, setError] = useState<string | null>(null);

  const wiki = (workspaceProjectIds ?? []).map((id) => getProjectById(id)).find((p) => isWikiProject(p));

  useEffect(() => {
    if (!wiki) return;
    const open = () => router.replace(`/${workspaceSlug}/projects/${wiki.id}/pages`);
    if (getProjectRoleByWorkspaceSlugAndProjectId(workspaceSlug, wiki.id)) {
      open();
      return;
    }
    joinProject(workspaceSlug, wiki.id)
      .then(open)
      .catch(() => setError("You don't have access to the Wiki. Ask a workspace admin."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wiki?.id, workspaceSlug]);

  const notFound = !wiki && loader !== "init-loader" && workspaceProjectIds !== undefined;

  return (
    <>
      <PageHead title="Wiki" />
      <div className="grid size-full place-items-center p-6 text-center">
        {error || notFound ? (
          <p className="max-w-md text-body-sm-regular text-secondary">
            {error ??
              `The Wiki isn't set up yet. A workspace admin can create a public project with the identifier ${WIKI_PROJECT_IDENTIFIER}.`}
          </p>
        ) : (
          <LogoSpinner />
        )}
      </div>
    </>
  );
}

export default observer(WikiEntryPage);
