/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { EPageAccess } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { PagesOutline } from "@makeplane/propel/icons";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { setToast } from "@plane/blocks/toast";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import { ProjectPageService } from "@/services/page/project-page.service";

const projectPageService = new ProjectPageService();

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Finds a page of this project that is already linked from the entity.
 * Pages are recognised by their URL: /<workspace>/projects/<project>/pages/<page-id>
 */
export const findLinkedPageId = (
  urls: (string | undefined)[] | undefined,
  workspaceSlug: string,
  projectId: string
): string | undefined => {
  const pattern = new RegExp(`/${workspaceSlug}/projects/${projectId}/pages/([0-9a-f-]{36})`, "i");
  for (const url of urls ?? []) {
    const match = url ? pattern.exec(url) : null;
    if (match) return match[1];
  }
  return undefined;
};

type Props = {
  workspaceSlug: string;
  projectId: string;
  /** Name for the new page, e.g. the module name or "PENG-42 Fix login". */
  pageName: string;
  /** Absolute URL of the module / work item, linked from the page body. */
  entityUrl: string;
  /** URLs of the links already attached to the module / work item. */
  existingLinkUrls: (string | undefined)[] | undefined;
  /** Attaches a link to the module / work item. */
  createLink: (data: { url: string; title: string }) => Promise<unknown>;
  /** "button" renders a labelled button, "icon" an icon button with tooltip. */
  display?: "button" | "icon";
};

/**
 * One-click "Create page" for a module or work item.
 * Creates a public project page, links it back to the entity and opens it.
 * If the entity already links to a page of this project, it becomes "Open page".
 */
export const EntityPageButton = observer(function EntityPageButton(props: Props) {
  const { workspaceSlug, projectId, pageName, entityUrl, existingLinkUrls, createLink, display = "icon" } = props;
  const [isCreating, setIsCreating] = useState(false);
  const router = useAppRouter();
  const { isMobile } = usePlatformOS();
  const { t } = useTranslation();

  const linkedPageId = findLinkedPageId(existingLinkUrls, workspaceSlug, projectId);
  const label = linkedPageId ? t("common.actions.open_page") : t("common.actions.create_page");
  const pagePath = (pageId: string) => `/${workspaceSlug}/projects/${projectId}/pages/${pageId}`;

  const handleClick = async () => {
    if (linkedPageId) {
      router.push(pagePath(linkedPageId));
      return;
    }
    if (isCreating) return;
    setIsCreating(true);
    try {
      const name = pageName.trim().slice(0, 255) || t("common.actions.create_page");
      const page = await projectPageService.create(workspaceSlug, projectId, {
        name,
        access: EPageAccess.PUBLIC,
        description_html: `<p>${t("common.entity_page.created_for")} <a href="${escapeHtml(entityUrl)}">${escapeHtml(
          name
        )}</a></p><h2>${t("common.entity_page.context")}</h2><p></p><h2>${t(
          "common.entity_page.decisions"
        )}</h2><p></p><h2>${t("common.entity_page.open_questions")}</h2><p></p>`,
      });
      if (!page?.id) throw new Error("Page was not created");
      try {
        await createLink({ url: `${window.location.origin}${pagePath(page.id)}`, title: `📄 ${name}` });
      } catch {
        // The page exists even if the back-link failed; tell the user but still open it.
        setToast({ type: "warning", title: t("common.entity_page.link_failed") });
      }
      router.push(pagePath(page.id));
    } catch (error: unknown) {
      const message = (error as { data?: { error?: string } })?.data?.error;
      setToast({ type: "error", title: t("common.entity_page.create_failed"), message });
    } finally {
      setIsCreating(false);
    }
  };

  if (display === "button")
    return (
      <Button
        variant="secondary"
        size="md"
        stretch="auto"
        label={label}
        loading={isCreating}
        disabled={isCreating}
        onClick={handleClick}
      />
    );

  return (
    <Tooltip label={label} disabled={isMobile}>
      <IconButton
        variant="secondary"
        size="md"
        onClick={handleClick}
        disabled={isCreating}
        icon={<Icon icon={PagesOutline} />}
        aria-label={label}
      />
    </Tooltip>
  );
});
