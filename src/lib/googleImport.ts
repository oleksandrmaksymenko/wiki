import "server-only";
import { fetchRemoteImage, isAllowedRemoteImage, saveImage, UploadError } from "./uploads";

const DRIVE = "https://www.googleapis.com/drive/v3";
const SHEETS = "https://sheets.googleapis.com/v4";
export const DOC_MIME = "application/vnd.google-apps.document";
export const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const MAX_SHEET_ROWS = 500;

export class ImportError extends Error {
  constructor(message: string, readonly status = 422) {
    super(message);
  }
}

async function google<T>(url: string, token: string, as: "json" | "text" = "json"): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 401) throw new ImportError("Доступ до Google застарів — спробуйте ще раз", 401);
  if (response.status === 403 || response.status === 404) {
    const body = await response.text();
    if (/SERVICE_DISABLED|has not been used|is disabled/i.test(body)) {
      throw new ImportError("На сервері не увімкнено потрібний Google API (Drive або Sheets)", 503);
    }
    throw new ImportError("Немає доступу до файлу — оберіть його у вікні Google", 403);
  }
  if (!response.ok) throw new ImportError(`Google відповів помилкою ${response.status}`, 502);
  return (as === "json" ? response.json() : response.text()) as Promise<T>;
}

export type SheetResult = { title: string; markdown: string; rows: number; truncated: boolean };
export type ImportResult =
  | { kind: "document"; fileId: string; title: string; markdown: string; warnings: string[] }
  | { kind: "spreadsheet"; fileId: string; title: string; sheets: SheetResult[] };

export async function importFromGoogle(fileId: string, token: string, uploaderId: number): Promise<ImportResult> {
  if (!/^[\w-]{10,128}$/.test(fileId)) throw new ImportError("Невірний ідентифікатор файлу", 400);
  const meta = await google<{ id: string; name: string; mimeType: string }>(
    `${DRIVE}/files/${fileId}?fields=id,name,mimeType&supportsAllDrives=true`,
    token,
  );
  if (meta.mimeType === DOC_MIME) {
    const exported = await google<string>(`${DRIVE}/files/${fileId}/export?mimeType=text/markdown`, token, "text");
    const { markdown, warnings } = await storeDocImages(exported, uploaderId);
    return { kind: "document", fileId, title: meta.name, markdown: tidyDocMarkdown(markdown), warnings };
  }
  if (meta.mimeType === SHEET_MIME) {
    return { kind: "spreadsheet", fileId, title: meta.name, sheets: await readSheets(fileId, token) };
  }
  throw new ImportError("Підтримуються лише Google Документи й Google Таблиці");
}

const NO_MATCHES: string[] = [];

export async function storeDocImages(source: string, uploaderId: number): Promise<{ markdown: string; warnings: string[] }> {
  const warnings: string[] = [];
  const cache = new Map<string, string>();
  const dataUri = /data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=\s]+/g;
  for (const uri of new Set(source.match(dataUri) ?? NO_MATCHES)) {
    try {
      const base64 = uri.slice(uri.indexOf(",") + 1).replace(/\s+/g, "");
      cache.set(uri, await saveImage(Buffer.from(base64, "base64"), "", uploaderId));
    } catch (error) {
      warnings.push(error instanceof UploadError ? error.message : "Зображення не вдалося зберегти");
      cache.set(uri, "");
    }
  }
  function storedUrl(uri: string) {
    return cache.get(uri) ?? "";
  }
  let markdown = source.replace(dataUri, storedUrl);
  const remoteUrls = markdown.match(/https:\/\/[\w.-]+\.googleusercontent\.com\/[^\s)>"]+/g) ?? NO_MATCHES;
  for (const remoteUrl of new Set(remoteUrls)) {
    try {
      if (!isAllowedRemoteImage(new URL(remoteUrl))) continue;
      markdown = markdown.split(remoteUrl).join(await saveImage(await fetchRemoteImage(remoteUrl), "", uploaderId));
    } catch {
      warnings.push("Одне із зображень лишилося посиланням на Google");
    }
  }
  markdown = markdown.replace(/^\[[^\]]+\]:\s*<>\s*$/gm, "");
  return { markdown, warnings: Array.from(new Set(warnings)) };
}

export function tidyDocMarkdown(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^(#{1,6}) \*\*(.+?)\*\*[ \t]*$/gm, "$1 $2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cell(value: unknown) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

function hasText(value: unknown) {
  return cell(value) !== "";
}

function rowHasText(row: unknown[]) {
  return row.some(hasText);
}

function usedWidth(row: unknown[]) {
  let width = row.length;
  while (width > 0 && cell(row[width - 1]) === "") width--;
  return width;
}

export function rowsToMarkdownTable(rows: unknown[][]): string {
  const filled = rows.filter(rowHasText);
  if (!filled.length) return "";
  const width = Math.max(...filled.map(usedWidth));
  function line(row: unknown[]) {
    return `| ${Array.from({ length: width }, (_cell, index) => cell(row[index])).join(" | ")} |`;
  }
  const [head, ...body] = filled;
  const lines = [line(head), line(Array(width).fill("---")), ...body.map(line)];
  return lines.join("\n");
}

type SheetInfo = { properties: { title: string; hidden?: boolean } };

function isVisibleSheet(sheet: SheetInfo) {
  return !sheet.properties.hidden;
}

function sheetTitle(sheet: SheetInfo) {
  return sheet.properties.title;
}

function rangeParam(title: string) {
  return `ranges=${encodeURIComponent(`'${title.replace(/'/g, "''")}'`)}`;
}

async function readSheets(fileId: string, token: string): Promise<SheetResult[]> {
  const info = await google<{ sheets: SheetInfo[] }>(
    `${SHEETS}/spreadsheets/${fileId}?fields=sheets.properties(title,hidden)`,
    token,
  );
  const titles = info.sheets.filter(isVisibleSheet).map(sheetTitle);
  if (!titles.length) return [];
  const query = titles.map(rangeParam).join("&");
  const data = await google<{ valueRanges: { values?: unknown[][] }[] }>(
    `${SHEETS}/spreadsheets/${fileId}/values:batchGet?${query}&valueRenderOption=FORMATTED_VALUE`,
    token,
  );
  return titles.map((title, index) => {
    const values = data.valueRanges[index]?.values ?? [];
    const truncated = values.length > MAX_SHEET_ROWS + 1;
    const table = rowsToMarkdownTable(truncated ? values.slice(0, MAX_SHEET_ROWS + 1) : values);
    return {
      title,
      rows: Math.max(0, values.length - 1),
      truncated,
      markdown: table + (truncated ? `\n\n_Показано перші ${MAX_SHEET_ROWS} рядків із ${values.length - 1}._` : ""),
    };
  });
}
