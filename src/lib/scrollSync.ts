type Anchor = { editor: number; preview: number };

let mirror: HTMLDivElement | null = null;
const cache = new WeakMap<HTMLTextAreaElement, { text: string; width: number; tops: number[] }>();

function offsetTopOf(element: Element) {
  return (element as HTMLElement).offsetTop;
}

function lineTops(textarea: HTMLTextAreaElement): number[] {
  const text = textarea.value;
  const width = textarea.clientWidth;
  const cached = cache.get(textarea);
  if (cached && cached.text === text && cached.width === width) return cached.tops;

  if (!mirror) {
    mirror = document.createElement("div");
    mirror.setAttribute("aria-hidden", "true");
    Object.assign(mirror.style, { position: "absolute", top: "0", left: "-99999px", visibility: "hidden" });
    document.body.appendChild(mirror);
  }
  const style = getComputedStyle(textarea);
  Object.assign(mirror.style, {
    width: `${width}px`,
    boxSizing: "border-box",
    padding: style.padding,
    font: style.font,
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    tabSize: style.tabSize,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    wordBreak: style.wordBreak,
  });
  const fragment = document.createDocumentFragment();
  for (const line of text.split("\n")) {
    const lineElement = document.createElement("div");
    lineElement.textContent = line || "​";
    fragment.appendChild(lineElement);
  }
  mirror.replaceChildren(fragment);
  const tops = Array.from(mirror.children, offsetTopOf);
  cache.set(textarea, { text, width, tops });
  return tops;
}

function anchors(textarea: HTMLTextAreaElement, preview: HTMLElement): Anchor[] {
  const tops = lineTops(textarea);
  const base = preview.getBoundingClientRect().top - preview.scrollTop;
  const list: Anchor[] = [{ editor: 0, preview: 0 }];
  for (const marked of preview.querySelectorAll<HTMLElement>("[data-line]")) {
    const editor = tops[Number(marked.dataset.line) - 1];
    if (editor == null) continue;
    const previewTop = marked.getBoundingClientRect().top - base;
    const last = list[list.length - 1];
    if (editor > last.editor && previewTop > last.preview) list.push({ editor, preview: previewTop });
  }
  const editorMax = textarea.scrollHeight - textarea.clientHeight;
  const previewMax = preview.scrollHeight - preview.clientHeight;
  while (list.length > 1 && list[list.length - 1].editor >= editorMax) list.pop();
  list.push({ editor: Math.max(editorMax, list[list.length - 1].editor + 1), preview: previewMax });
  return list;
}

export function syncPreview(textarea: HTMLTextAreaElement, preview: HTMLElement) {
  if (!preview.offsetParent) return;
  const list = anchors(textarea, preview);
  const scrollTop = textarea.scrollTop;
  let index = 1;
  while (index < list.length - 1 && list[index].editor < scrollTop) index++;
  const from = list[index - 1];
  const to = list[index];
  const progress = Math.min(1, Math.max(0, (scrollTop - from.editor) / (to.editor - from.editor)));
  preview.scrollTop = from.preview + progress * (to.preview - from.preview);
}
