"use client";

import { useEffect, useId, useRef, useState } from "react";

const CONFIG = {
  config: { theme: "auto", securityLevel: "strict" },
} as const;

export function Mermaid({ chart }: { chart: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rendered = useRef(false);
  const renderCount = useRef(0);
  const id = "mermaid-" + useId().replace(/[^a-zA-Z0-9]/g, "");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        try {
          const { default: mermaid } = await import("mermaid");
          const result = await mermaid.render(`${id}-${++renderCount.current}`, chart, CONFIG);
          if (cancelled) return;
          rendered.current = true;
          setSvg(result.svg);
          setError(null);
        } catch (error) {
          if (!cancelled) setError(error instanceof Error ? error.message : String(error));
        }
      },
      rendered.current ? 300 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [chart, id]);

  return (
    <figure className="not-prose my-6 space-y-2">
      {svg ? (
        <div
          className="flex justify-center overflow-x-auto rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 [&>svg]:h-auto [&>svg]:max-w-full"
          style={error ? { opacity: 0.4 } : undefined}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        !error && (
          <div className="flex h-32 animate-pulse items-center justify-center rounded-lg border border-zinc-200 text-sm text-zinc-400 dark:border-zinc-800">
            Малюю діаграму…
          </div>
        )
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950">
          <p className="font-medium text-red-700 dark:text-red-300">Помилка в діаграмі</p>
          <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-red-800 dark:text-red-200">{error}</pre>
          {!svg && (
            <pre className="mt-2 overflow-x-auto rounded bg-white/60 p-2 font-mono text-xs text-zinc-700 dark:bg-black/30 dark:text-zinc-300">{chart}</pre>
          )}
        </div>
      )}
    </figure>
  );
}
