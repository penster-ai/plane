/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo, useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Avatar } from "@makeplane/propel/components/avatar";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TPageVersion } from "@plane/types";
import { cn, getFileURL, renderFormattedDate, renderFormattedTime } from "@plane/utils";
// components
import type { TPageRootHandlers } from "@/components/pages/editor/page-root";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useQueryParams } from "@/hooks/use-query-params";
// services
import { PageExtrasService } from "@/services/page/page-extras.service";
// store
import type { TPageInstance } from "@/store/pages/base-page";
// local imports
import { PAGE_NAVIGATION_PANE_VERSION_QUERY_PARAM } from "..";

type Props = {
  handleClose: () => void;
  page: TPageInstance;
  versionHistory: Pick<TPageRootHandlers, "fetchAllVersions">;
};

type TVersionGroup = {
  key: string;
  label: string;
  versions: TPageVersion[];
};

type VersionRowProps = {
  href: string;
  isActive: boolean;
  version?: TPageVersion;
  onRename?: (label: string) => Promise<void>;
};

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const pageExtrasService = new PageExtrasService();

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return window.btoa(binary);
};

/** (penster) small inline "name this version" form */
function VersionNameForm(props: {
  initial?: string;
  placeholder: string;
  submitLabel: string;
  onSubmit: (label: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { initial = "", placeholder, submitLabel, onSubmit, onCancel } = props;
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onSubmit(value.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="flex flex-col gap-1.5 rounded-md border border-subtle p-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={value}
        maxLength={255}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        className="w-full rounded-sm border border-subtle bg-transparent px-2 py-1 text-body-xs-regular text-primary outline-none focus:border-accent-strong"
      />
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" stretch="auto" label="Cancel" onClick={onCancel} />
        <Button variant="primary" size="sm" stretch="auto" label={submitLabel} loading={busy} type="submit" />
      </div>
    </form>
  );
}

const getStartOfDay = (value: Date | string) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const VersionRow = observer(function VersionRow(props: VersionRowProps) {
  const { href, isActive, version, onRename } = props;
  const [isRenaming, setIsRenaming] = useState(false);
  // store hooks
  const { getUserDetails } = useMember();
  // translation
  const { t } = useTranslation();
  // derived values
  const versionCreator = version ? getUserDetails(version.owned_by) : undefined;

  if (isRenaming && version && onRename)
    return (
      <li>
        <VersionNameForm
          initial={version.label ?? ""}
          placeholder="Version name (empty to remove)"
          submitLabel="Save"
          onSubmit={async (label) => {
            await onRename(label);
            setIsRenaming(false);
          }}
          onCancel={() => setIsRenaming(false)}
        />
      </li>
    );

  return (
    <li className="group/version relative">
      {version && onRename && (
        <button
          type="button"
          onClick={() => setIsRenaming(true)}
          className="absolute top-1.5 right-1.5 z-[1] hidden rounded-sm px-1.5 py-0.5 text-caption-sm-medium text-tertiary group-hover/version:block hover:bg-layer-transparent-hover hover:text-primary"
        >
          {version.label ? "Rename" : "Name"}
        </button>
      )}
      <Link
        href={href}
        className={cn("flex flex-col gap-1 rounded-md p-1.5 transition-colors", {
          "bg-layer-transparent-selected": isActive,
          "hover:bg-layer-transparent-hover": !isActive,
        })}
      >
        {version?.label && <p className="truncate pr-12 text-body-sm-semibold text-primary">🏷 {version.label}</p>}
        <p className={cn("text-body-sm-medium", version?.label ? "text-secondary" : "text-primary")}>
          {version
            ? `${renderFormattedDate(version.last_saved_at)}, ${renderFormattedTime(version.last_saved_at)}`
            : t("page_navigation_pane.tabs.info.version_history.current_version")}
        </p>
        {version && (
          <span className="flex items-center gap-1">
            <Avatar
              alt={versionCreator?.display_name}
              fallback={versionCreator?.display_name?.[0]?.toUpperCase()}
              size="2xs"
              src={getFileURL(versionCreator?.avatar_url ?? "")}
            />
            <span className="truncate text-caption-sm-regular text-secondary">
              {versionCreator?.display_name ?? t("common.deactivated_user")}
            </span>
          </span>
        )}
      </Link>
    </li>
  );
});

export const PageNavigationPaneVersionHistoryPanel = observer(function PageNavigationPaneVersionHistoryPanel(
  props: Props
) {
  const { handleClose, page, versionHistory } = props;
  const { workspaceSlug, projectId } = useParams();
  const [isSaving, setIsSaving] = useState(false);
  // navigation
  const searchParams = useSearchParams();
  const activeVersion = searchParams.get(PAGE_NAVIGATION_PANE_VERSION_QUERY_PARAM);
  // derived values
  const { id } = page;
  // translation
  const { currentLocale, t } = useTranslation();
  // query params
  const { updateQueryParams } = useQueryParams();
  // fetch all versions
  const {
    data: versionsList,
    error: versionsListError,
    isValidating: isValidatingVersions,
    mutate: mutateVersionsList,
  } = useSWR(id ? `PAGE_VERSIONS_LIST_${id}` : null, id ? () => versionHistory.fetchAllVersions(id) : null);

  // (penster) named versions
  const canName = !!workspaceSlug && !!projectId && !!id;
  const saveVersion = async (label: string) => {
    if (!canName || !label) return;
    let doc: { html?: string; binary?: Uint8Array | null } = {};
    try {
      doc = page.editor?.editorRef?.getDocument() ?? {};
    } catch {
      doc = {};
    }
    try {
      await pageExtrasService.saveVersion(workspaceSlug.toString(), projectId.toString(), id, {
        label,
        ...(doc.html && doc.binary ? { description_html: doc.html, description_binary: toBase64(doc.binary) } : {}),
      });
      setIsSaving(false);
      await mutateVersionsList();
      setToast({ type: "success", title: `Saved version "${label}"` });
    } catch (error: unknown) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "Version could not be saved" });
    }
  };
  const renameVersion = async (versionId: string, label: string) => {
    if (!canName) return;
    try {
      await pageExtrasService.labelVersion(workspaceSlug.toString(), projectId.toString(), id, versionId, label);
      await mutateVersionsList();
    } catch {
      setToast({ type: "error", title: "Version could not be renamed" });
    }
  };

  const getVersionLink = useCallback(
    (versionID?: string) =>
      versionID
        ? updateQueryParams({ paramsToAdd: { [PAGE_NAVIGATION_PANE_VERSION_QUERY_PARAM]: versionID } })
        : updateQueryParams({ paramsToRemove: [PAGE_NAVIGATION_PANE_VERSION_QUERY_PARAM] }),
    [updateQueryParams]
  );

  // versions grouped by the day they were saved, newest first. Today's group always exists since it
  // holds the current version; today and yesterday read as relative days.
  const versionGroups = useMemo<TVersionGroup[]>(() => {
    // Intl knows Ukrainian as "uk"; the app stores it as "ua"
    const intlLocale = currentLocale === "ua" ? "uk" : currentLocale;
    const relativeDayFormatter = new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" });
    const dayFormatter = new Intl.DateTimeFormat(intlLocale, { weekday: "short", day: "numeric", month: "short" });
    const today = getStartOfDay(new Date());

    const getGroupLabel = (day: Date) => {
      const dayOffset = Math.round((day.getTime() - today.getTime()) / DAY_IN_MS);
      return dayOffset === 0 || dayOffset === -1
        ? relativeDayFormatter.format(dayOffset, "day")
        : dayFormatter.format(day);
    };

    const groups = new Map<string, TVersionGroup>([
      [today.toDateString(), { key: today.toDateString(), label: getGroupLabel(today), versions: [] }],
    ]);
    for (const version of versionsList ?? []) {
      const day = getStartOfDay(version.last_saved_at);
      const key = day.toDateString();
      const group = groups.get(key) ?? { key, label: getGroupLabel(day), versions: [] };
      group.versions.push(version);
      groups.set(key, group);
    }
    return Array.from(groups.values());
  }, [currentLocale, versionsList]);

  return (
    <div className="flex h-full flex-col px-3.5">
      <div className="flex h-6 shrink-0 items-center justify-between gap-2">
        <h2 className="text-body-sm-medium text-primary">
          {t("page_navigation_pane.tabs.info.version_history.label")}
        </h2>
        <IconButton
          variant="ghost"
          size="xs"
          icon={<Icon icon={CloseOutline} />}
          onClick={handleClose}
          aria-label={t("page_navigation_pane.close_button")}
        />
      </div>
      {canName && (
        <div className="mt-3">
          {isSaving ? (
            <VersionNameForm
              placeholder="e.g. v1.0 – approved"
              submitLabel="Save version"
              onSubmit={saveVersion}
              onCancel={() => setIsSaving(false)}
            />
          ) : (
            <Button
              variant="secondary"
              size="sm"
              stretch="full"
              label="Save version…"
              onClick={() => setIsSaving(true)}
            />
          )}
          <p className="mt-1 text-caption-sm-regular text-tertiary">Named versions are kept forever.</p>
        </div>
      )}
      <div className="vertical-scrollbar mt-4 scrollbar-sm flex-1 space-y-4 overflow-y-auto pb-4">
        {versionsListError ? (
          <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
            <p className="text-caption-md-regular text-secondary">
              {t("page_navigation_pane.tabs.version_history.list_error_description")}
            </p>
            <Button
              variant="ghost"
              size="sm"
              stretch="auto"
              loading={isValidatingVersions}
              onClick={() => void mutateVersionsList()}
              label={t("page_navigation_pane.tabs.version_history.try_again")}
            />
          </div>
        ) : (
          versionGroups.map((group, index) => (
            <div key={group.key}>
              <p className="mb-2 text-caption-md-medium text-tertiary first-letter:uppercase">{group.label}</p>
              <ul className="flex flex-col gap-1">
                {index === 0 && <VersionRow href={getVersionLink()} isActive={!activeVersion} />}
                {group.versions.map((version) => (
                  <VersionRow
                    key={version.id}
                    href={getVersionLink(version.id)}
                    isActive={activeVersion === version.id}
                    version={version}
                    onRename={canName ? (label) => renameVersion(version.id, label) : undefined}
                  />
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
});
