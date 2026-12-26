"use client";

import { useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { GoogleImportConfig } from "@/lib/googleAuth";
import { Markdown } from "./Markdown";

declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

type SheetResult = { title: string; markdown: string; rows: number; truncated: boolean };
type ImportResult =
  | { kind: "document"; fileId: string; title: string; markdown: string; warnings: string[] }
  | { kind: "spreadsheet"; fileId: string; title: string; sheets: SheetResult[] };

export type ImportApply = {
  markdown: string;
  mode: "replace" | "append";
  title: string;
  fileId: string;
  kind: "document" | "spreadsheet";
};

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const MIME = "application/vnd.google-apps.document,application/vnd.google-apps.spreadsheet";

const BUTTON_CLASS = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";
const NO_SHEETS = new Set<number>();

export function fileIdFromLink(input: string): string | null {
  const trimmed = input.trim();
  const match = trimmed.match(/\/d\/([\w-]{10,})/) ?? trimmed.match(/[?&]id=([\w-]{10,})/);
  if (match) return match[1];
  return /^[\w-]{20,}$/.test(trimmed) ? trimmed : null;
}

const loaded = new Map<string, Promise<void>>();
function loadScript(src: string) {
  if (!loaded.has(src)) {
    loaded.set(
      src,
      new Promise<void>(function load(resolve, reject) {
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.onload = function handleLoad() {
          resolve();
        };
        script.onerror = function handleError() {
          loaded.delete(src);
          reject(new Error("Не вдалося завантажити скрипт Google"));
        };
        document.head.appendChild(script);
      }),
    );
  }
  return loaded.get(src)!;
}

let cachedToken: { value: string; expires: number } | null = null;

async function getAccessToken(config: GoogleImportConfig): Promise<string> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  await loadScript("https://accounts.google.com/gsi/client");
  return new Promise(function requestToken(resolve, reject) {
    function handleToken(response: any) {
      if (response.error || !response.access_token) {
        reject(new Error("Google не надав доступ"));
        return;
      }
      cachedToken = { value: response.access_token, expires: Date.now() + Number(response.expires_in ?? 3600) * 1000 };
      resolve(response.access_token);
    }
    function handleTokenError(error: any) {
      reject(new Error(error?.type === "popup_closed" ? "Вікно Google закрито" : "Не вдалося отримати доступ до Google"));
    }
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: config.clientId,
      scope: SCOPE,
      hd: config.domain,
      callback: handleToken,
      error_callback: handleTokenError,
    });
    client.requestAccessToken({ prompt: "" });
  });
}

async function pickFile(config: GoogleImportConfig, token: string, onlyId?: string): Promise<string | null> {
  await loadScript("https://apis.google.com/js/api.js");
  await new Promise<void>(function loadPicker(resolve) {
    window.gapi.load("picker", resolve);
  });
  const pickerApi = window.google.picker;
  return new Promise(function showPicker(resolve) {
    function handlePicked(data: any) {
      const action = data[pickerApi.Response.ACTION];
      if (action === pickerApi.Action.PICKED) resolve(data[pickerApi.Response.DOCUMENTS][0][pickerApi.Document.ID]);
      else if (action === pickerApi.Action.CANCEL) resolve(null);
    }
    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS)
      .setMimeTypes(MIME)
      .setMode(pickerApi.DocsViewMode.LIST)
      .setIncludeFolders(true);
    if (onlyId) view.setFileIds(onlyId);
    const picker = new pickerApi.PickerBuilder()
      .addView(view)
      .enableFeature(pickerApi.Feature.SUPPORT_DRIVES)
      .setOAuthToken(token)
      .setDeveloperKey(config.apiKey)
      .setAppId(config.appId)
      .setLocale("uk")
      .setTitle(onlyId ? "Підтвердіть файл" : "Оберіть документ або таблицю")
      .setCallback(handlePicked)
      .build();
    picker.setVisible(true);
  });
}

async function fetchImport(fileId: string, token: string): Promise<{ ok: true; data: ImportResult } | { ok: false; status: number; error: string }> {
  const response = await fetch("/api/import/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId, accessToken: token }),
  });
  const body = await response.json().catch(emptyBody);
  return response.ok
    ? { ok: true, data: body }
    : { ok: false, status: response.status, error: body.error ?? `Помилка ${response.status}` };
}

function emptyBody() {
  return {};
}

function allSheets(result: ImportResult) {
  return result.kind === "spreadsheet" ? new Set(result.sheets.keys()) : NO_SHEETS;
}

export function GoogleImport({
  config,
  hasContent,
  onApply,
  refreshFileId,
}: {
  config: GoogleImportConfig | null;
  hasContent: boolean;
  onApply: (imported: ImportApply) => void;
  refreshFileId?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [selected, setSelected] = useState<Set<number>>(NO_SHEETS);

  function open() {
    setError(null);
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  function close() {
    dialog.current?.close();
  }

  async function run(fileId?: string) {
    if (!config) return;
    setError(null);
    setResult(null);
    try {
      close();
      const token = await getAccessToken(config);
      let id = fileId ?? null;
      let response = id ? await fetchImport(id, token) : null;
      if (!id || (response && !response.ok && response.status === 403)) {
        id = await pickFile(config, token, id ?? undefined);
        if (!id) return;
        open();
        setBusy("Імпортую…");
        response = await fetchImport(id, token);
      } else {
        open();
      }
      if (response && !response.ok) {
        if (response.status === 401) cachedToken = null;
        throw new Error(response.error);
      }
      const data = (response as { data: ImportResult }).data;
      setResult(data);
      setSelected(allSheets(data));
    } catch (error) {
      open();
      setError(error instanceof Error ? error.message : "Не вдалося імпортувати");
    } finally {
      setBusy(null);
    }
  }

  function importLink() {
    const id = fileIdFromLink(link);
    if (!id) {
      setError("Не схоже на посилання на Google Документ чи Таблицю");
      return;
    }
    void run(id);
  }

  function markdownToApply(): string {
    if (!result) return "";
    if (result.kind === "document") return result.markdown;
    const chosen = result.sheets.filter((_sheet, index) => selected.has(index));
    if (chosen.length === 1) return chosen[0].markdown;
    return chosen.map((sheet) => `## ${sheet.title}\n\n${sheet.markdown || "_Порожній аркуш_"}`).join("\n\n");
  }

  function apply(mode: "replace" | "append") {
    if (!result) return;
    onApply({ markdown: markdownToApply(), mode, title: result.title, fileId: result.fileId, kind: result.kind });
    close();
    setResult(null);
    setLink("");
  }

  function handleTrigger() {
    if (refreshFileId && config) void run(refreshFileId);
    else open();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialog.current) close();
  }

  function handlePickFromDrive() {
    void run();
  }

  function handleLinkChange(event: ChangeEvent<HTMLInputElement>) {
    setLink(event.target.value);
  }

  function handleLinkKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    importLink();
  }

  function toggleSheet(index: number, checked: boolean) {
    setSelected(function update(previous) {
      const next = new Set(previous);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  function handleAppend() {
    apply("append");
  }

  function handleReplace() {
    apply("replace");
  }

  const preview = markdownToApply();

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        title={refreshFileId ? "Підтягнути свіжу версію з Google" : "Імпорт з Google Документів або Таблиць"}
        className={
          refreshFileId
            ? "text-sm text-blue-600 hover:underline dark:text-blue-400"
            : "min-w-8 rounded-md px-2 py-1 text-sm hover:bg-zinc-200 dark:hover:bg-zinc-800"
        }
      >
        {refreshFileId ? "↻ Оновити з Google" : "⇩ Google"}
      </button>

      <dialog
        ref={dialog}
        onClick={handleBackdropClick}
        className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
            <h2 className="font-semibold">{result ? `Імпорт: ${result.title}` : "Імпорт з Google"}</h2>
            <button type="button" onClick={close} aria-label="Закрити" className="rounded px-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              ✕
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            {busy && <p className="animate-pulse text-sm text-blue-600">{busy}</p>}

            {!config && (
              <div className="space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                <p>Імпорт з Google Drive ще не налаштований на сервері (потрібні GOOGLE_API_KEY і GOOGLE_PROJECT_NUMBER).</p>
                <p>
                  Поки що можна просто <strong>скопіювати</strong> текст у Google Docs чи клітинки в Google Sheets і{" "}
                  <strong>вставити</strong> в редактор (Ctrl+V) — форматування, таблиці й картинки збережуться.
                </p>
              </div>
            )}

            {config && !result && !busy && (
              <div className="space-y-4">
                <button type="button" onClick={handlePickFromDrive} className={`${BUTTON_CLASS} w-full bg-blue-600 py-2.5 text-white hover:bg-blue-700`}>
                  Обрати файл у Google Drive
                </button>
                <div className="flex gap-2">
                  <input
                    suppressHydrationWarning
                    value={link}
                    onChange={handleLinkChange}
                    onKeyDown={handleLinkKeyDown}
                    placeholder="або вставте посилання: https://docs.google.com/…"
                    aria-label="Посилання на документ"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
                  />
                  <button type="button" onClick={importLink} className={`${BUTTON_CLASS} border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800`}>
                    Імпорт
                  </button>
                </div>
                <p className="text-xs text-zinc-500">
                  Документ перетвориться на Markdown разом із картинками; з таблиці можна обрати аркуші. Коментарі, кольори
                  й об’єднані клітинки не переносяться.
                </p>
              </div>
            )}

            {result?.kind === "document" && result.warnings.length > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                {result.warnings.join(" · ")}
              </p>
            )}

            {result?.kind === "spreadsheet" && (
              <fieldset className="space-y-1">
                <legend className="mb-1 text-sm font-medium">Аркуші</legend>
                {result.sheets.map((sheet, index) => (
                  <SheetOption key={index} sheet={sheet} index={index} checked={selected.has(index)} onToggle={toggleSheet} />
                ))}
              </fieldset>
            )}

            {result && (
              <div className="max-h-[45vh] overflow-auto rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                {preview.trim() ? <Markdown>{preview}</Markdown> : <p className="text-sm text-zinc-400">Нічого не обрано</p>}
              </div>
            )}
          </div>

          {result && (
            <div className="flex justify-end gap-2 border-t border-zinc-200 px-5 py-3 dark:border-zinc-800">
              <button type="button" onClick={close} className={`${BUTTON_CLASS} hover:bg-zinc-100 dark:hover:bg-zinc-800`}>
                Скасувати
              </button>
              {hasContent && (
                <button type="button" disabled={!preview.trim()} onClick={handleAppend} className={`${BUTTON_CLASS} border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800`}>
                  Додати в кінець
                </button>
              )}
              <button type="button" disabled={!preview.trim()} onClick={handleReplace} className={`${BUTTON_CLASS} bg-blue-600 text-white hover:bg-blue-700`}>
                {hasContent ? "Замінити текст" : "Вставити"}
              </button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

function SheetOption({
  sheet,
  index,
  checked,
  onToggle,
}: {
  sheet: SheetResult;
  index: number;
  checked: boolean;
  onToggle: (index: number, checked: boolean) => void;
}) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onToggle(index, event.target.checked);
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <input suppressHydrationWarning type="checkbox" checked={checked} onChange={handleChange} />
      {sheet.title} <span className="text-zinc-400">· {sheet.rows} рядків{sheet.truncated ? " (буде обрізано)" : ""}</span>
    </label>
  );
}
