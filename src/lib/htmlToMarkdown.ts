import TurndownService from "turndown";

const STRIKE_TAGS: TurndownService.TagName[] = ["del", "s"];
const DROPPED_TAGS: TurndownService.TagName[] = ["button", "input", "select", "textarea"];

export function shouldConvertHtml(html: string): boolean {
  if (/docs-internal-guid|google-sheets-html-origin/.test(html)) return true;
  return /<(h[1-6]|ul|ol|table|strong|em|img|blockquote|a\s[^>]*href)\b/i.test(html);
}

function unwrap(element: Element) {
  element.replaceWith(...Array.from(element.childNodes));
}

function removeElement(element: Element) {
  element.remove();
}

function wrapIn(element: Element, tag: string) {
  const wrapper = element.ownerDocument.createElement(tag);
  wrapper.append(...Array.from(element.childNodes));
  element.append(wrapper);
}

function styleToTags(element: HTMLElement) {
  const style = element.style;
  if (!element.textContent?.trim()) return;
  const bold = /^(bold|[6-9]00)$/.test(style.fontWeight);
  const italic = style.fontStyle === "italic";
  const strike = /line-through/.test(style.textDecoration || style.textDecorationLine);
  const code = /mono|courier|consolas/i.test(style.fontFamily);
  if (code && element.tagName === "SPAN") wrapIn(element, "code");
  if (strike) wrapIn(element, "del");
  if (italic) wrapIn(element, "em");
  if (bold && element.tagName === "SPAN") wrapIn(element, "strong");
}

function unwrapParagraph(paragraph: Element) {
  if (paragraph.nextElementSibling) paragraph.after(paragraph.ownerDocument.createElement("br"));
  unwrap(paragraph);
}

function nestListInPreviousItem(list: Element) {
  const previous = list.previousElementSibling;
  if (previous?.tagName === "LI") previous.append(list);
}

function unwrapGoogleRedirect(anchor: HTMLAnchorElement) {
  try {
    const url = new URL(anchor.getAttribute("href")!);
    const target = url.searchParams.get("q");
    if (/^(www\.)?google\.com$/.test(url.hostname) && url.pathname === "/url" && target) anchor.setAttribute("href", target);
  } catch {}
}

function normalize(document: Document) {
  document.querySelectorAll("meta, style, script, title, colgroup").forEach(removeElement);
  document.querySelectorAll('b[id^="docs-internal-guid"]').forEach(unwrap);
  document.querySelectorAll("google-sheets-html-origin").forEach(unwrap);
  document.querySelectorAll<HTMLElement>("span, td, th").forEach(styleToTags);
  document.querySelectorAll("span").forEach(unwrap);
  document.querySelectorAll("li > p, td > p, th > p").forEach(unwrapParagraph);
  document.querySelectorAll("ul > ul, ul > ol, ol > ul, ol > ol").forEach(nestListInPreviousItem);
  document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach(unwrapGoogleRedirect);
}

function strikethrough(content: string) {
  return content.trim() ? `~~${content}~~` : content;
}

function isLineBreakInCell(node: HTMLElement) {
  return node.nodeName === "BR" && !!node.parentElement?.closest("td, th");
}

function space() {
  return " ";
}

function listItem(content: string, node: TurndownService.Node, options: TurndownService.Options) {
  const parent = node.parentElement;
  let prefix = `${options.bulletListMarker} `;
  if (parent?.nodeName === "OL") {
    const start = Number(parent.getAttribute("start") ?? 1);
    prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
  }
  const body = content
    .replace(/^\n+/, "")
    .replace(/\n+$/, "\n")
    .replace(/\n(?!$)/g, `\n${" ".repeat(prefix.length)}`);
  return prefix + body + (node.nextSibling && !body.endsWith("\n") ? "\n" : "");
}

function service(): TurndownService {
  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "_",
    strongDelimiter: "**",
  });

  function cellText(cell: HTMLTableCellElement) {
    return turndown.turndown(cell.innerHTML).replace(/\n+/g, " ").replace(/\|/g, "\\|").trim();
  }

  function rowCells(row: HTMLTableRowElement) {
    return Array.from(row.cells, cellText);
  }

  function table(_content: string, node: TurndownService.Node) {
    const rows = Array.from((node as HTMLTableElement).rows, rowCells);
    const width = Math.max(0, ...rows.map((row) => row.length));
    if (!width) return "";
    function line(cells: string[]) {
      return `| ${Array.from({ length: width }, (_cell, index) => cells[index] ?? "").join(" | ")} |`;
    }
    const [head, ...body] = rows;
    const lines = [line(head), line(Array(width).fill("---")), ...body.map(line)];
    return `\n\n${lines.join("\n")}\n\n`;
  }

  turndown.addRule("strikethrough", { filter: STRIKE_TAGS, replacement: strikethrough });
  turndown.addRule("lineBreakInCell", { filter: isLineBreakInCell, replacement: space });
  turndown.addRule("table", { filter: "table", replacement: table });
  turndown.addRule("listItem", { filter: "li", replacement: listItem });
  turndown.remove(DROPPED_TAGS);
  return turndown;
}

export function htmlToMarkdown(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  normalize(document);
  return service()
    .turndown(document.body)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function googleImageUrls(markdown: string): string[] {
  const urls = new Set<string>();
  for (const match of markdown.matchAll(/!\[[^\]]*\]\((https:\/\/[^)\s]+)\)/g)) {
    try {
      const host = new URL(match[1]).hostname;
      if (host === "googleusercontent.com" || host.endsWith(".googleusercontent.com")) urls.add(match[1]);
    } catch {}
  }
  return Array.from(urls);
}
