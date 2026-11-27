/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { convertMarkdownToHTML, extractMarkdownTitle } from "../markdown-to-html";

describe("convertMarkdownToHTML", () => {
  it("converts headings, emphasis, links and lists", () => {
    const html = convertMarkdownToHTML(
      "## Goals\n\nSome **bold** and *italic* [link](https://example.com)\n\n- one\n- two\n\n1. first\n"
    );
    expect(html).toContain("<h2");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain("<ul");
    expect(html).toContain("<ol");
  });

  it("converts GFM tables, task lists and code blocks", () => {
    const html = convertMarkdownToHTML(
      "| A | B |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n- [ ] todo\n\n```ts\nconst a = 1;\n```\n"
    );
    expect(html).toContain("<table");
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain("<pre");
    expect(html).toContain("const a = 1;");
  });

  it("escapes raw HTML instead of rendering it", () => {
    const html = convertMarkdownToHTML('Hello <script>alert(1)</script> <img src=x onerror="alert(1)">');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("extractMarkdownTitle", () => {
  it("uses the first H1 as the title and removes it from the body", () => {
    expect(extractMarkdownTitle("# My plan\n\nBody")).toEqual({ title: "My plan", body: "Body" });
  });

  it("prefers front matter title and strips the front matter", () => {
    const { title, body } = extractMarkdownTitle('---\ntitle: "From FM"\ntags: [a]\n---\n# Heading\n\nText');
    expect(title).toBe("From FM");
    expect(body).toContain("# Heading");
  });

  it("returns no title when there is no H1", () => {
    expect(extractMarkdownTitle("## Sub\n\nText").title).toBeUndefined();
  });
});
