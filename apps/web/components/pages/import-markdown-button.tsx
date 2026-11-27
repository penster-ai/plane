/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { EPageAccess } from "@plane/constants";
import { convertMarkdownToHTML, extractMarkdownTitle } from "@plane/editor/lib";
import { useTranslation } from "@plane/i18n";
import { Button } from "@makeplane/propel/components/button";
import { setToast } from "@plane/blocks/toast";
import type { TPage } from "@plane/types";

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ACCEPT = ".md,.markdown,.mdown,.txt,text/markdown,text/plain";

type Props = {
  /** Creates a page in the current project (from the project page store). */
  createPage: (data: Partial<TPage>) => Promise<TPage | undefined>;
  /** Private when the user is on the "Private" pages tab, public otherwise. */
  access: EPageAccess;
  /** Called with the page when exactly one file was imported, e.g. to open it. */
  onImported?: (page: TPage) => void;
};

const fileBaseName = (fileName: string) => fileName.replace(/\.(md|markdown|mdown|txt)$/i, "").replace(/[_-]+/g, " ");

/**
 * "Import .md" for the project pages list: pick one or more Markdown files and each becomes a page.
 * The page title comes from front matter `title`, the first `# Heading`, or the file name.
 */
export const ImportMarkdownButton = observer(function ImportMarkdownButton(props: Props) {
  const { createPage, access, onImported } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const { t } = useTranslation();

  const importFile = async (file: File): Promise<TPage | undefined> => {
    if (file.size > MAX_FILE_SIZE) {
      setToast({ type: "error", title: t("common.markdown_import.too_large", { name: file.name }) });
      return undefined;
    }
    const text = await file.text();
    if (!text.trim()) {
      setToast({ type: "error", title: t("common.markdown_import.empty", { name: file.name }) });
      return undefined;
    }
    const { title, body } = extractMarkdownTitle(text);
    const name = (title || fileBaseName(file.name)).trim().slice(0, 255) || file.name;
    try {
      return await createPage({ name, access, description_html: convertMarkdownToHTML(body) || "<p></p>" });
    } catch (error: unknown) {
      const message = (error as { data?: { error?: string } })?.data?.error;
      setToast({ type: "error", title: t("common.markdown_import.failed", { name: file.name }), message });
      return undefined;
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    setIsImporting(true);
    const created: TPage[] = [];
    try {
      // one at a time keeps the pages list order stable and avoids hammering the API
      for (const file of files) {
        // oxlint-disable-next-line no-await-in-loop
        const page = await importFile(file);
        if (page) created.push(page);
      }
    } finally {
      setIsImporting(false);
      if (inputRef.current) inputRef.current.value = "";
    }
    if (created.length === 1) {
      setToast({ type: "success", title: t("common.markdown_import.imported_one", { name: created[0].name ?? "" }) });
      onImported?.(created[0]);
    } else if (created.length > 1) {
      setToast({ type: "success", title: t("common.markdown_import.imported_many", { count: created.length }) });
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <Button
        variant="secondary"
        size="md"
        stretch="auto"
        label={isImporting ? t("common.markdown_import.importing") : t("common.actions.import_markdown")}
        loading={isImporting}
        disabled={isImporting}
        onClick={() => inputRef.current?.click()}
      />
    </>
  );
});
