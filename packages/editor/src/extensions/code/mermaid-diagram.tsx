/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";

export const MERMAID_LANGUAGE = "mermaid";

type TMermaidModule = typeof import("mermaid").default;

let mermaidPromise: Promise<TMermaidModule> | null = null;
let renderCount = 0;

// mermaid is large, so it is only fetched the first time a page shows a diagram
const loadMermaid = () => {
  mermaidPromise ??= import("mermaid").then((m) => m.default);
  return mermaidPromise;
};

const isDarkTheme = () => document.documentElement.getAttribute("data-theme")?.startsWith("dark") ?? false;

const useIsDarkTheme = () => {
  const [isDark, setIsDark] = useState(isDarkTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setIsDark(isDarkTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return isDark;
};

type Props = {
  source: string;
};

/** Renders mermaid source as an SVG diagram; parse errors are shown instead of the diagram. */
export function MermaidDiagram({ source }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const isDark = useIsDarkTheme();

  useEffect(() => {
    const text = source.trim();
    if (!text) {
      if (containerRef.current) containerRef.current.innerHTML = "";
      setError(null);
      return;
    }
    let cancelled = false;
    // wait for typing to pause before re-rendering
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const mermaid = await loadMermaid();
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            suppressErrorRendering: true,
            theme: isDark ? "dark" : "default",
          });
          const { svg } = await mermaid.render(`plane-mermaid-${++renderCount}`, text);
          if (cancelled || !containerRef.current) return;
          containerRef.current.innerHTML = svg;
          setError(null);
        } catch (e) {
          if (cancelled) return;
          setError(e instanceof Error ? e.message : String(e));
        }
      })();
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source, isDark]);

  return (
    <div contentEditable={false} className="mermaid-diagram">
      {error && (
        <pre className="mb-2 rounded-md bg-danger-subtle p-2 text-caption-sm-regular whitespace-pre-wrap text-danger-primary">
          {error}
        </pre>
      )}
      <div
        ref={containerRef}
        className={`flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full ${error ? "opacity-40" : ""}`}
      />
    </div>
  );
}
