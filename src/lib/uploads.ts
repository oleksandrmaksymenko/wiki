import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function sniffImage(buf: Buffer): string | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString("latin1"))) return "image/gif";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.length >= 12 && buf.subarray(4, 8).toString("latin1") === "ftyp" && /^avi[fs]$/.test(buf.subarray(8, 12).toString("latin1"))) return "image/avif";
  return null;
}

export class UploadError extends Error {}

export async function saveImage(data: Buffer, filename: string, uploaderId: number | null): Promise<string> {
  if (data.length === 0) throw new UploadError("Порожній файл");
  if (data.length > MAX_UPLOAD_BYTES) throw new UploadError("Файл більший за 5 МБ");
  const mime = sniffImage(data);
  if (!mime) throw new UploadError("Дозволені лише зображення PNG, JPEG, GIF, WebP або AVIF");

  const sha256 = createHash("sha256").update(data).digest("hex");
  const [existing] = await db.select({ id: uploads.id }).from(uploads).where(eq(uploads.sha256, sha256)).limit(1);
  if (existing) return `/uploads/${existing.id}`;

  const id = randomBytes(12).toString("base64url");
  await db.insert(uploads).values({ id, sha256, mime, size: data.length, filename: filename.slice(0, 255), data, uploaderId });
  return `/uploads/${id}`;
}

export function isAllowedRemoteImage(url: URL): boolean {
  return url.protocol === "https:" && (url.hostname === "googleusercontent.com" || url.hostname.endsWith(".googleusercontent.com"));
}

export async function fetchRemoteImage(raw: string, init?: { headers?: Record<string, string> }): Promise<Buffer> {
  let url = new URL(raw);
  for (let hop = 0; hop < 4; hop++) {
    if (!isAllowedRemoteImage(url)) throw new UploadError("Адреса зображення не дозволена");
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers: init?.headers, cache: "no-store" });
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      url = new URL(response.headers.get("location")!, url);
      continue;
    }
    if (!response.ok || !response.body) throw new UploadError(`Не вдалося завантажити зображення (${response.status})`);
    if (Number(response.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) throw new UploadError("Зображення більше за 5 МБ");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) throw new UploadError("Зображення більше за 5 МБ");
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new UploadError("Забагато перенаправлень");
}
