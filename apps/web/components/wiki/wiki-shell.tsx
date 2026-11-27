/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// hooks
import { useProject } from "@/hooks/store/use-project";
// local imports
import { isWikiProject } from "./helpers";
import { WikiTree } from "./wiki-tree";

/** In the Wiki project, shows the page tree to the left of the pages screens. Elsewhere renders children only. */
export const WikiShell = observer(function WikiShell({ children }: { children: ReactNode }) {
  const { workspaceSlug, projectId, pageId } = useParams();
  const { getProjectById } = useProject();
  const project = getProjectById(projectId?.toString());
  if (!workspaceSlug || !projectId || !isWikiProject(project)) return <>{children}</>;
  return (
    <div className="flex h-full w-full overflow-hidden">
      <WikiTree
        workspaceSlug={workspaceSlug.toString()}
        projectId={projectId.toString()}
        activePageId={pageId?.toString()}
      />
      <div className="relative h-full min-w-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
});
