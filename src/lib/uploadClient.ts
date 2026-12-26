export type UploadResult = { name: string; url?: string; error?: string };

function emptyBody() {
  return {};
}

export async function uploadFiles(files: File[]): Promise<UploadResult[]> {
  const form = new FormData();
  for (const file of files) form.append("file", file);
  const response = await fetch("/api/uploads", { method: "POST", body: form });
  const data = await response.json().catch(emptyBody);
  if (!response.ok) {
    const error = data.error ?? `Помилка ${response.status}`;
    return files.map((file) => ({ name: file.name, error }));
  }
  return data.files;
}

export async function rehostImage(url: string): Promise<string> {
  const response = await fetch("/api/uploads/remote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = await response.json().catch(emptyBody);
  if (!response.ok || !data.url) throw new Error(data.error ?? `Помилка ${response.status}`);
  return data.url;
}

export function isImageFile(file: File) {
  return /^image\/(png|jpe?g|gif|webp|avif)$/.test(file.type);
}
