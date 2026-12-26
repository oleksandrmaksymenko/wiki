"use client";

import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { googleImageUrls, htmlToMarkdown, shouldConvertHtml } from "@/lib/htmlToMarkdown";
import { isImageFile, rehostImage, uploadFiles } from "@/lib/uploadClient";
import { syncPreview } from "@/lib/scrollSync";
import { Markdown } from "./Markdown";

type Mode = "write" | "split" | "preview";

type Props = {
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeight?: string;
  toolbarExtra?: ReactNode;
};

type Tool = {
  label: string;
  title: string;
  key?: string;
  apply: (selected: string) => { text: string; select?: [number, number] };
};

function wrap(before: string, after: string, fallback: string): Tool["apply"] {
  return function wrapSelection(selected) {
    const inner = selected || fallback;
    return { text: before + inner + after, select: [before.length, before.length + inner.length] };
  };
}

function prefixLines(prefix: (index: number) => string): Tool["apply"] {
  return function prefixSelection(selected) {
    const text = (selected || "елемент")
      .split("\n")
      .map((line, index) => prefix(index) + line)
      .join("\n");
    return { text, select: [0, text.length] };
  };
}

function constantPrefix(prefix: string) {
  return function samePrefix() {
    return prefix;
  };
}

function numberedPrefix(index: number) {
  return `${index + 1}. `;
}

function insertDiagram(): ReturnType<Tool["apply"]> {
  const text =
    "```mermaid\nflowchart LR\n  A[Початок] --> B{Умова?}\n  B -->|Так| C[Результат]\n  B -->|Ні| D[Інший шлях]\n```\n";
  return { text, select: [11, text.length - 5] };
}

function insertTable(): ReturnType<Tool["apply"]> {
  return { text: "| Колонка 1 | Колонка 2 |\n| --- | --- |\n| Значення | Значення |" };
}

const TOOLS: Tool[] = [
  { label: "B", title: "Жирний (Ctrl+B)", key: "b", apply: wrap("**", "**", "жирний") },
  { label: "I", title: "Курсив (Ctrl+I)", key: "i", apply: wrap("_", "_", "курсив") },
  { label: "S", title: "Закреслений", apply: wrap("~~", "~~", "текст") },
  { label: "H2", title: "Заголовок", apply: prefixLines(constantPrefix("## ")) },
  { label: "H3", title: "Підзаголовок", apply: prefixLines(constantPrefix("### ")) },
  { label: "🔗", title: "Посилання (Ctrl+K)", key: "k", apply: wrap("[", "](https://)", "текст") },
  { label: "[[ ]]", title: "Вікі-посилання на статтю", apply: wrap("[[", "]]", "Назва статті") },
  { label: "`", title: "Код", apply: wrap("`", "`", "код") },
  { label: "```", title: "Блок коду", apply: wrap("```\n", "\n```", "код") },
  { label: "•", title: "Список", apply: prefixLines(constantPrefix("- ")) },
  { label: "1.", title: "Нумерований список", apply: prefixLines(numberedPrefix) },
  { label: "☑", title: "Чекліст", apply: prefixLines(constantPrefix("- [ ] ")) },
  { label: "❝", title: "Цитата", apply: prefixLines(constantPrefix("> ")) },
  { label: "◇", title: "Діаграма (Mermaid)", apply: insertDiagram },
  { label: "▦", title: "Таблиця", apply: insertTable },
];

const MODES: { mode: Mode; label: string }[] = [
  { mode: "write", label: "Редактор" },
  { mode: "split", label: "Поруч" },
  { mode: "preview", label: "Перегляд" },
];

const ICON_BUTTON_CLASS =
  "rounded-md px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800";

function countWords(text: string) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function toggleValue(value: boolean) {
  return !value;
}

export function MarkdownEditor({ name, value, onChange, placeholder, minHeight = "28rem", toolbarExtra }: Props) {
  const [mode, setMode] = useState<Mode>("split");
  const [fullscreen, setFullscreen] = useState(false);
  const [syncScroll, setSyncScroll] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const shiftHeld = useRef(false);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  const previewRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const preview = useDeferredValue(value);

  function syncNow() {
    if (textareaRef.current && previewRef.current) syncPreview(textareaRef.current, previewRef.current);
  }

  function sync() {
    if (!syncScroll || mode !== "split") return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(syncNow);
  }

  useEffect(sync);
  useEffect(function observePreviewSize() {
    const previewElement = previewRef.current;
    if (!previewElement) return;
    const observer = new ResizeObserver(sync);
    observer.observe(previewElement);
    if (previewElement.firstElementChild) observer.observe(previewElement.firstElementChild);
    return function disconnect() {
      observer.disconnect();
    };
  });

  useEffect(
    function lockFullscreen() {
      if (!fullscreen) return;
      function handleEscape(event: globalThis.KeyboardEvent) {
        if (event.key === "Escape") setFullscreen(false);
      }
      document.addEventListener("keydown", handleEscape);
      const overflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      textareaRef.current?.focus();
      return function unlock() {
        document.removeEventListener("keydown", handleEscape);
        document.body.style.overflow = overflow;
      };
    },
    [fullscreen],
  );

  function setText(next: string) {
    valueRef.current = next;
    onChange(next);
  }

  function insertAtCursor(text: string) {
    const textarea = textareaRef.current;
    const current = valueRef.current;
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;
    setText(current.slice(0, start) + text + current.slice(end));
    requestAnimationFrame(function placeCaret() {
      textarea?.focus();
      textarea?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  function replaceText(from: string, to: string) {
    if (valueRef.current.includes(from)) setText(valueRef.current.split(from).join(to));
  }

  async function uploadImages(files: File[]) {
    const images = files.filter(isImageFile);
    if (images.length < files.length) setProblem("Пропущено файли, що не є зображеннями (PNG, JPEG, GIF, WebP, AVIF)");
    if (!images.length) return;
    const tokens = images.map((image) => {
      const id = Math.random().toString(36).slice(2, 8);
      return {
        file: image,
        alt: image.name.replace(/\.[^.]+$/, "").replace(/[[\]]/g, "") || "image",
        placeholder: `![⏳ Завантаження ${image.name.replace(/[[\]()]/g, "")}…](#upload-${id})`,
      };
    });
    insertAtCursor(tokens.map((token) => token.placeholder).join("\n\n") + "\n");
    setStatus(`Завантажую ${images.length === 1 ? "зображення" : `${images.length} зображень`}…`);
    try {
      const results = await uploadFiles(images);
      const failed: string[] = [];
      for (const [index, result] of results.entries()) {
        const token = tokens[index];
        if (result.url) replaceText(token.placeholder, `![${token.alt}](${result.url})`);
        else {
          replaceText(token.placeholder + "\n\n", "");
          replaceText(token.placeholder, "");
          failed.push(`${result.name}: ${result.error}`);
        }
      }
      if (failed.length) setProblem(failed.join("; "));
    } catch {
      for (const token of tokens) replaceText(token.placeholder, "");
      setProblem("Не вдалося завантажити зображення");
    } finally {
      setStatus(null);
    }
  }

  async function rehostGoogleImages(markdown: string) {
    const urls = googleImageUrls(markdown);
    let failed = 0;
    for (const [index, url] of urls.entries()) {
      setStatus(`Переношу зображення з Google (${index + 1}/${urls.length})…`);
      try {
        replaceText(url, await rehostImage(url));
      } catch {
        failed++;
      }
    }
    setStatus(null);
    if (failed) setProblem(`${failed} зображень не вдалося перенести — вони лишилися посиланнями на Google`);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    setProblem(null);
    const files = Array.from(event.clipboardData.files);
    const html = event.clipboardData.getData("text/html");
    if (files.length && files.some(isImageFile) && !html) {
      event.preventDefault();
      void uploadImages(files);
      return;
    }
    if (shiftHeld.current || !html || !shouldConvertHtml(html)) return;
    event.preventDefault();
    const markdown = htmlToMarkdown(html);
    insertAtCursor(markdown);
    void rehostGoogleImages(markdown);
  }

  function handleDrop(event: DragEvent<HTMLTextAreaElement>) {
    setDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (!files.length) return;
    event.preventDefault();
    textareaRef.current?.focus();
    void uploadImages(files);
  }

  function handleDragOver(event: DragEvent<HTMLTextAreaElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setDragging(true);
  }

  function handleDragLeave() {
    setDragging(false);
  }

  function applyTool(tool: Tool) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const { selectionStart: start, selectionEnd: end } = textarea;
    const { text, select } = tool.apply(value.slice(start, end));
    onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(function selectInserted() {
      textarea.focus();
      const [selectFrom, selectTo] = select ?? [text.length, text.length];
      textarea.setSelectionRange(start + selectFrom, start + selectTo);
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    shiftHeld.current = event.shiftKey;
    if (event.key === "Tab") {
      event.preventDefault();
      const textarea = event.currentTarget;
      const { selectionStart: start, selectionEnd: end } = textarea;
      onChange(value.slice(0, start) + "  " + value.slice(end));
      requestAnimationFrame(function placeCaret() {
        textarea.setSelectionRange(start + 2, start + 2);
      });
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "s") {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
      return;
    }
    const tool = TOOLS.find((candidate) => candidate.key === key);
    if (tool) {
      event.preventDefault();
      applyTool(tool);
    }
  }

  function handleKeyUp(event: KeyboardEvent<HTMLTextAreaElement>) {
    shiftHeld.current = event.shiftKey;
  }

  function handleTextChange(event: ChangeEvent<HTMLTextAreaElement>) {
    onChange(event.target.value);
  }

  function handlePickImages() {
    fileInput.current?.click();
  }

  function handleFilesChosen(event: ChangeEvent<HTMLInputElement>) {
    void uploadImages(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function handleToggleSync() {
    setSyncScroll(toggleValue);
  }

  function handleToggleFullscreen() {
    setFullscreen(toggleValue);
  }

  function handleDismissProblem() {
    setProblem(null);
  }

  const words = countWords(value);

  return (
    <div
      className={`flex flex-col overflow-hidden border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900 ${
        fullscreen ? "fixed inset-0 z-50 !m-0" : "rounded-xl border"
      }`}
      role={fullscreen ? "dialog" : undefined}
      aria-modal={fullscreen || undefined}
      aria-label={fullscreen ? "Редактор на весь екран" : undefined}
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap gap-0.5" role="toolbar" aria-label="Форматування">
          {TOOLS.map((tool) => (
            <ToolButton key={tool.title} tool={tool} disabled={mode === "preview"} onApply={applyTool} />
          ))}
          <button
            type="button"
            title="Вставити зображення (або перетягніть / вставте Ctrl+V)"
            aria-label="Вставити зображення"
            disabled={mode === "preview"}
            onClick={handlePickImages}
            className="min-w-8 rounded-md px-2 py-1 text-sm hover:bg-zinc-200 disabled:opacity-40 dark:hover:bg-zinc-800"
          >
            🖼
          </button>
          <input
            suppressHydrationWarning
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
            multiple
            hidden
            onChange={handleFilesChosen}
          />
          {toolbarExtra}
        </div>
        <div className="flex items-center gap-1">
          {mode === "split" && (
            <button
              type="button"
              onClick={handleToggleSync}
              aria-pressed={syncScroll}
              title={syncScroll ? "Синхронна прокрутка увімкнена" : "Синхронна прокрутка вимкнена"}
              className={`${ICON_BUTTON_CLASS} hidden md:block ${syncScroll ? "text-blue-600 dark:text-blue-400" : "opacity-50"}`}
            >
              ⇅
            </button>
          )}
          <div className="flex rounded-lg bg-zinc-200 p-0.5 text-sm dark:bg-zinc-800" role="tablist">
            {MODES.map((option) => (
              <ModeTab key={option.mode} mode={option.mode} label={option.label} selected={mode === option.mode} onSelect={setMode} />
            ))}
          </div>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-pressed={fullscreen}
            title={fullscreen ? "Вийти з повноекранного режиму (Esc)" : "На весь екран"}
            aria-label={fullscreen ? "Вийти з повноекранного режиму" : "На весь екран"}
            className={ICON_BUTTON_CLASS}
          >
            {fullscreen ? "✕" : "⛶"}
          </button>
        </div>
      </div>

      <div
        className={`grid min-h-0 ${mode === "split" ? "md:grid-cols-2" : "grid-cols-1"} ${
          fullscreen ? "flex-1" : "resize-y overflow-hidden"
        }`}
        style={fullscreen ? undefined : { height: minHeight, minHeight: "10rem" }}
      >
        <textarea
          suppressHydrationWarning
          ref={textareaRef}
          name={name}
          value={value}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          onScroll={sync}
          onKeyUp={handleKeyUp}
          onPaste={handlePaste}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          placeholder={placeholder}
          spellCheck
          className={`${mode === "preview" ? "sr-only" : ""} ${
            mode === "split" ? "md:border-r md:border-zinc-200 md:dark:border-zinc-800" : ""
          } h-full w-full resize-none bg-transparent p-4 font-mono text-sm leading-6 outline-none ${
            dragging ? "bg-blue-50 outline-2 outline-dashed outline-blue-400 dark:bg-blue-950" : ""
          }`}
        />
        <div
          ref={previewRef}
          className={`${mode === "write" ? "hidden" : ""} ${
            mode === "split" ? "hidden md:block" : ""
          } h-full min-h-0 overflow-auto p-4 ${fullscreen && mode === "preview" ? "mx-auto w-full max-w-4xl" : ""}`}
          aria-live="polite"
        >
          {preview.trim() ? (
            <Markdown sourceLines>{preview}</Markdown>
          ) : (
            <p className="text-sm text-zinc-400">Тут з’явиться попередній перегляд…</p>
          )}
        </div>
      </div>

      <div className="flex justify-between gap-3 border-t border-zinc-200 px-3 py-1.5 text-xs text-zinc-500 dark:border-zinc-800">
        <span className="truncate" role="status">
          {problem ? (
            <span className="text-red-600 dark:text-red-400">
              {problem}{" "}
              <button type="button" onClick={handleDismissProblem} className="underline">
                OK
              </button>
            </span>
          ) : status ? (
            <span className="text-blue-600 dark:text-blue-400">{status}</span>
          ) : fullscreen ? (
            <>Esc — вийти · Ctrl+S — зберегти</>
          ) : (
            <>
              Markdown (GFM): таблиці, чеклісти, <code>[[вікі-посилання]]</code>, діаграми <code>```mermaid</code>
            </>
          )}
        </span>
        <span className="shrink-0">
          {words} слів · {value.length} символів
        </span>
      </div>
    </div>
  );
}

function ToolButton({ tool, disabled, onApply }: { tool: Tool; disabled: boolean; onApply: (tool: Tool) => void }) {
  function handleClick() {
    onApply(tool);
  }

  return (
    <button
      type="button"
      title={tool.title}
      aria-label={tool.title}
      disabled={disabled}
      onClick={handleClick}
      className="min-w-8 rounded-md px-2 py-1 font-mono text-sm text-zinc-700 hover:bg-zinc-200 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      {tool.label}
    </button>
  );
}

function ModeTab({
  mode,
  label,
  selected,
  onSelect,
}: {
  mode: Mode;
  label: string;
  selected: boolean;
  onSelect: (mode: Mode) => void;
}) {
  function handleClick() {
    onSelect(mode);
  }

  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={handleClick}
      className={`rounded-md px-3 py-1 ${
        selected ? "bg-white shadow-sm dark:bg-zinc-950" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      } ${mode === "split" ? "hidden md:block" : ""}`}
    >
      {label}
    </button>
  );
}
