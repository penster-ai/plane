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

// Served by the Penster bridge on the same domain (see bridge/app/main.py, /bridge/share/api/*)
const shareApi = async (pageId: string, method: "GET" | "POST", suffix = ""): Promise<string | null> => {
  const response = await fetch(`/bridge/share/api/${pageId}${suffix}`, { method, credentials: "same-origin" });
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { url: string | null }).url;
};

/** Publish a page as a public, read-only web page with a secret link (no login needed to read it). */
export const ShareToWebModal = observer(function ShareToWebModal(props: Props) {
  const { isOpen, onClose, page } = props;
  const [url, setUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!isOpen || !page.id) return;
    setIsLoading(true);
    shareApi(page.id, "GET")
      .then(setUrl)
      .catch(() => setUrl(null))
      .finally(() => setIsLoading(false));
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
          </div>
        ) : (
          <p>
            Create a secret link to a clean, read-only web version of{" "}
            <span className="font-medium text-primary">{getPageName(page.name)}</span>, images included. Anyone with the
            link can read it without logging in. Search engines won&apos;t index it, and you can stop sharing any time.
          </p>
        )
      }
    />
  );
});
