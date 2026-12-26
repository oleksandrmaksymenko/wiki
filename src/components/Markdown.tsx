import type React from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { pageHref, slugify } from "@/lib/slug";
import { Mermaid } from "./Mermaid";

function wikiLinkToMarkdown(match: string, target: string, label?: string) {
  const slug = slugify(target);
  return slug ? `[${(label ?? target).trim()}](${pageHref(slug)})` : match;
}

function expandPart(part: string, index: number) {
  return index % 2 === 1 ? part : part.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, wikiLinkToMarkdown);
}

function expandWikiLinks(source: string): string {
  return source
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map(expandPart)
    .join("");
}

type HastNode = { type: string; tagName?: string; value?: string; properties?: { className?: unknown }; children?: HastNode[] };

function mermaidSource(pre: HastNode | undefined): string | null {
  const code = pre?.children?.[0];
  const classes = code?.tagName === "code" ? code.properties?.className : undefined;
  if (!Array.isArray(classes) || !classes.includes("language-mermaid")) return null;
  return (code!.children ?? [])
    .map((child) => child.value ?? "")
    .join("")
    .replace(/\n$/, "");
}

type ElementProps<Tag extends keyof React.JSX.IntrinsicElements> = React.JSX.IntrinsicElements[Tag] & { node?: unknown };

function MarkdownInput({ node, ...rest }: ElementProps<"input">) {
  return <input {...rest} suppressHydrationWarning />;
}

function MarkdownPre({ node, children, ...rest }: ElementProps<"pre">) {
  const chart = mermaidSource(node as HastNode | undefined);
  if (chart == null) return <pre {...rest}>{children}</pre>;
  const line = (rest as Record<string, unknown>)["data-line"] as number | undefined;
  return (
    <div data-line={line}>
      <Mermaid chart={chart} />
    </div>
  );
}

function MarkdownLink({ href = "", children, node, ref, ...rest }: ElementProps<"a">) {
  if (href.startsWith("/") && !href.startsWith("//")) {
    return (
      <Link href={href} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" {...rest}>
      {children}
    </a>
  );
}

const components: Components = {
  input: MarkdownInput,
  pre: MarkdownPre,
  a: MarkdownLink,
};

const remarkPlugins = [remarkGfm];

type PositionedNode = HastNode & { position?: { start: { line: number } }; properties?: Record<string, unknown> };
const NO_CHILDREN: HastNode[] = [];
const BLOCK_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "pre", "blockquote", "table", "tr", "hr", "img"]);

function markSourceLines(node: PositionedNode) {
  if (node.type === "element" && node.tagName && BLOCK_TAGS.has(node.tagName) && node.position) {
    node.properties = { ...node.properties, dataLine: node.position.start.line };
  }
  for (const child of node.children ?? NO_CHILDREN) markSourceLines(child as PositionedNode);
}

function rehypeSourceLines() {
  return markSourceLines;
}
const lineRehypePlugins = [rehypeSourceLines];

export function Markdown({ children, sourceLines = false }: { children: string; sourceLines?: boolean }) {
  return (
    <div className="prose prose-zinc max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-img:rounded-lg prose-pre:bg-zinc-900 prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-zinc-100 prose-code:px-1 prose-code:font-normal dark:prose-code:bg-zinc-800 prose-pre:prose-code:bg-transparent prose-pre:prose-code:p-0">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={sourceLines ? lineRehypePlugins : undefined}
        components={components}
      >
        {expandWikiLinks(children)}
      </ReactMarkdown>
    </div>
  );
}
