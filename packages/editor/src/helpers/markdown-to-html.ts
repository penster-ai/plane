/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Editor } from "@tiptap/core";
import { Markdown } from "tiptap-markdown";
// extensions
import {
  CoreEditorExtensionsWithoutProps,
  DocumentEditorExtensionsWithoutProps,
} from "@/extensions/core-without-props";

/**
 * Converts Markdown (CommonMark + GFM tables / task lists) into editor HTML.
 *
 * The Markdown is parsed by a headless editor that uses the same schema as the document editor,
 * so the result only contains nodes the editor understands and round-trips cleanly.
 * Raw HTML inside the Markdown is ignored for safety.
 */
export const convertMarkdownToHTML = (markdown: string): string => {
  // element: null keeps the editor headless (no view / plugins), we only need the parsed document
  const editor = new Editor({
    element: null,
    extensions: [
      ...CoreEditorExtensionsWithoutProps,
      ...DocumentEditorExtensionsWithoutProps,
      Markdown.configure({ html: false, breaks: false, linkify: true, transformPastedText: false }),
    ],
    content: markdown,
  });
  try {
    return editor.getHTML();
  } finally {
    editor.destroy();
  }
};

/**
 * Splits a leading YAML front matter block and the first level-1 heading off a Markdown file.
 * The heading (or the front matter `title`) is returned as the page title and removed from the body,
 * so it is not shown twice.
 */
export const extractMarkdownTitle = (markdown: string): { title: string | undefined; body: string } => {
  let body = markdown.replace(/^﻿/, "");
  let title: string | undefined;
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(body);
  if (frontMatter) {
    const titleLine = /^title:\s*["']?(.+?)["']?\s*$/m.exec(frontMatter[1]);
    if (titleLine) title = titleLine[1].trim();
    body = body.slice(frontMatter[0].length);
  }
  const heading = /^\s*#\s+(.+?)\s*#*\s*(?:\r?\n|$)/.exec(body);
  if (heading) {
    title = title ?? heading[1].trim();
    if (heading[1].trim() === title) body = body.slice(heading[0].length);
  }
  return { title, body };
};
