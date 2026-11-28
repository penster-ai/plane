/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { copyTextToClipboard, getPageName } from "@plane/utils";
// store types
import type { TPageInstance } from "@/store/pages/base-page";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  page: TPageInstance;
};

type TSharedVersion = { id: string; label: string; saved_at: string; url: string | null };
type TShareState = { url: string | null; versions?: TSharedVersion[] };

// Served by the Penster bridge on the same domain (see bridge/app/main.py, /bridge/share/api/*)
const shareRequest = async (pageId: string, method: "GET" | "POST", suffix = ""): Promise<TShareState> => {
  const response = await fetch(`/bridge/share/api/${pageId}${suffix}`, { method, credentials: "same-origin" });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as TShareState;
};
const shareApi = async (pageId: string, method: "GET" | "POST", suffix = ""): Promise<string | null> =>
  (await shareRequest(pageId, method, suffix)).url;

/** Publish a page as a public, read-only web page with a secret link (no login needed to read it). */
export const ShareToWebModal = observer(function ShareToWebModal(props: Props) {
  const { isOpen, onClose, page } = props;
  const [url, setUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [versions, setVersions] = useState<TSharedVersion[]>([]);

  useEffect(() => {
    if (!isOpen || !page.id) return;
    const pageId = page.id;
    const load = async () => {
      setIsLoading(true);
      try {
        const state = await shareRequest(pageId, "GET");
        setUrl(state.url);
        setVersions(state.versions ?? []);
      } catch {
        setUrl(null);
        setVersions([]);
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [isOpen, page.id]);

  const copy = async (link: string) => {
    await copyTextToClipboard(link);
    setToast({ type: "success", title: "Public link copied" });
  };

  const handlePrimary = async () => {
    if (!page.id) return;
    if (url) {
      await copy(url);
      return;
    }
    setIsBusy(true);
    try {
      const created = await shareApi(page.id, "POST");
      setUrl(created);
      if (created) await copy(created);
    } catch {
      setToast({ type: "error", title: "Could not create a public link" });
    } finally {
      setIsBusy(false);
    }
  };

  // a link that always shows one saved version, even after the page changes
  const toggleVersionShare = async (version: TSharedVersion) => {
    if (!page.id) return;
    setIsBusy(true);
    try {
      const suffix = `/version/${version.id}${version.url ? "/revoke" : ""}`;
      const versionUrl = await shareApi(page.id, "POST", suffix);
      setVersions((list) => list.map((v) => (v.id === version.id ? { ...v, url: versionUrl } : v)));
      if (versionUrl) await copy(versionUrl);
      else setToast({ type: "success", title: "Stopped sharing that version." });
    } catch {
      setToast({ type: "error", title: "Could not update the version link" });
    } finally {
      setIsBusy(false);
    }
  };

  const versionList =
    versions.length > 0 ? (
      <div className="mt-4 space-y-2 border-t border-subtle pt-3">
        <p className="text-body-xs-semibold text-secondary">Saved versions (fixed links that never change)</p>
        {versions.map((version) => (
          <div key={version.id} className="flex items-center gap-2 text-body-xs-regular">
            <span className="min-w-0 flex-1 truncate text-primary" title={version.label}>
              🏷 {version.label}
            </span>
            {version.url && (
              <button
                type="button"
                className="text-accent-primary hover:underline"
                onClick={() => void copy(version.url as string)}
              >
                Copy link
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              className={version.url ? "text-danger-primary hover:underline" : "text-accent-primary hover:underline"}
              onClick={() => void toggleVersionShare(version)}
            >
              {version.url ? "Stop" : "Share"}
            </button>
          </div>
        ))}
      </div>
    ) : null;

  const handleStop = async () => {
    if (!page.id) return;
    setIsBusy(true);
    try {
      setUrl(await shareApi(page.id, "POST", "/revoke"));
      setToast({ type: "success", title: "Stopped sharing. The old link no longer works." });
    } catch {
      setToast({ type: "error", title: "Could not stop sharing" });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ConfirmDialog
      isOpen={isOpen}
      handleClose={onClose}
      handleSubmit={handlePrimary}
      isSubmitting={isBusy || isLoading}
      variant="primary"
      title="Share to web"
      primaryButtonText={{
        loading: isLoading ? "Loading" : "Working",
        default: url ? "Copy link" : "Create public link",
      }}
      secondaryButtonText="Close"
      content={
        url ? (
          <div className="space-y-3">
            <p>
              <span className="font-medium text-primary">{getPageName(page.name)}</span> is public. Anyone with this
              link can read it, without logging in. It stays up to date as the page changes.
            </p>
            <a href={url} target="_blank" rel="noreferrer" className="block break-all text-accent-primary underline">
              {url}
            </a>
            <button
              type="button"
              className="text-body-xs-medium text-danger-primary hover:underline"
              onClick={() => void handleStop()}
              disabled={isBusy}
            >
              Stop sharing
            </button>
            {versionList}
          </div>
        ) : (
          <div>
            <p>
              Create a secret link to a clean, read-only web version of{" "}
              <span className="font-medium text-primary">{getPageName(page.name)}</span>, images included. Anyone with
              the link can read it without logging in. Search engines won&apos;t index it, and you can stop sharing any
              time.
            </p>
            {versionList}
          </div>
        )
      }
    />
  );
});
