/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { cn } from "@plane/utils";

type TBlock = { tag: string; text: string };
type TDiffRow = TBlock & { kind: "same" | "added" | "removed" };

const LIST_LIKE = new Set(["UL", "OL", "TABLE", "TBODY", "THEAD", "BLOCKQUOTE", "DIV"]);

/** Page HTML -> flat list of text blocks (paragraphs, headings, list items, table rows, images). */
export const toBlocks = (html: string): TBlock[] => {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  const out: TBlock[] = [];
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toUpperCase();
      if (LIST_LIKE.has(tag)) {
        walk(child);
        continue;
      }
      if (tag === "IMAGE-COMPONENT" || tag === "IMG") {
        out.push({ tag: "IMG", text: `[image ${child.getAttribute("src") ?? ""}]` });
        continue;
      }
      if (tag === "LI" && child.querySelector("ul,ol")) {
        // a list item with a nested list: its own line, then the nested items
        const own = Array.from(child.childNodes)
          .filter((n) => !(n instanceof Element && ["UL", "OL"].includes(n.tagName)))
          .map((n) => n.textContent ?? "")
          .join(" ");
        out.push({ tag, text: own.replace(/\s+/g, " ").trim() });
        child.querySelectorAll(":scope > ul, :scope > ol").forEach((list) => walk(list));
        continue;
      }
      const text = (child.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text || tag === "HR") out.push({ tag, text: tag === "HR" ? "———" : text });
    }
  };
  walk(doc.body);
  return out;
};

const key = (b: TBlock) => `${b.tag}|${b.text}`;

/** Longest-common-subsequence diff over blocks (pages are small enough for O(n·m)). */
export const diffBlocks = (before: TBlock[], after: TBlock[]): TDiffRow[] => {
  const n = before.length;
  const m = after.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = key(before[i]) === key(after[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const rows: TDiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(before[i]) === key(after[j])) {
      rows.push({ ...before[i], kind: "same" });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      rows.push({ ...before[i], kind: "removed" });
      i++;
    } else {
      rows.push({ ...after[j], kind: "added" });
      j++;
    }
  }
  while (i < n) rows.push({ ...before[i++], kind: "removed" });
  while (j < m) rows.push({ ...after[j++], kind: "added" });
  return rows;
};

const TAG_CLASS: Record<string, string> = {
  H1: "text-h4-semibold",
  H2: "text-h5-semibold",
  H3: "text-body-lg-semibold",
  PRE: "font-mono text-body-xs-regular whitespace-pre-wrap",
  LI: "pl-4 before:mr-2 before:content-['•']",
  IMG: "italic text-tertiary",
};

type Props = {
  /** the older content (the selected version) */
  beforeHTML: string;
  /** the newer content (the page as it is now) */
  afterHTML: string;
  beforeLabel: string;
  afterLabel: string;
};

/** What changed between a version and the current page: removed blocks in red, added blocks in green. */
export function PageVersionDiff(props: Props) {
  const { beforeHTML, afterHTML, beforeLabel, afterLabel } = props;
  const rows = useMemo(() => diffBlocks(toBlocks(beforeHTML), toBlocks(afterHTML)), [beforeHTML, afterHTML]);
  const added = rows.filter((r) => r.kind === "added").length;
  const removed = rows.filter((r) => r.kind === "removed").length;

  return (
    <div className="mx-auto w-full max-w-[720px] px-5 pb-16">
      <p className="mb-4 text-body-xs-regular text-secondary">
        Changes from <strong>{beforeLabel}</strong> to <strong>{afterLabel}</strong>:{" "}
        <span className="text-success-primary">+{added}</span> / <span className="text-danger-primary">−{removed}</span>{" "}
        blocks
      </p>
      {added === 0 && removed === 0 ? (
        <p className="text-body-sm-regular text-tertiary">No differences.</p>
      ) : (
        <div className="flex flex-col gap-1">
          {rows.map((row, index) => (
            <div
              // rows have no stable id; the diff is recomputed as a whole
              // oxlint-disable-next-line no-array-index-key
              key={index}
              className={cn("rounded-sm px-2 py-1 text-body-sm-regular", TAG_CLASS[row.tag], {
                "text-secondary": row.kind === "same",
                "bg-success-subtle text-primary": row.kind === "added",
                "decoration-danger-primary/60 bg-danger-subtle text-primary line-through": row.kind === "removed",
              })}
            >
              <span className="font-mono mr-2 inline-block w-3 text-tertiary select-none">
                {row.kind === "added" ? "+" : row.kind === "removed" ? "−" : ""}
              </span>
              {row.text || " "}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
