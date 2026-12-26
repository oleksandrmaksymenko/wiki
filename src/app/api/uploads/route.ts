import { NextResponse, type NextRequest } from "next/server";
import { rejectCrossOrigin } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { MAX_UPLOAD_BYTES, saveImage, UploadError } from "@/lib/uploads";

function isFile(value: FormDataEntryValue): value is File {
  return value instanceof File;
}

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Увійдіть, щоб завантажувати файли" }, { status: 401 });

  const length = Number(request.headers.get("content-length"));
  if (!length || length > 20 * MAX_UPLOAD_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Завеликий запит" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Очікується multipart/form-data" }, { status: 400 });
  }
  const files = form.getAll("file").filter(isFile);
  if (!files.length) return NextResponse.json({ error: "Немає файлів" }, { status: 400 });

  const results = [];
  for (const file of files.slice(0, 20)) {
    try {
      const url = await saveImage(Buffer.from(await file.arrayBuffer()), file.name, user.id);
      results.push({ name: file.name, url });
    } catch (error) {
      if (!(error instanceof UploadError)) throw error;
      results.push({ name: file.name, error: error.message });
    }
  }
  return NextResponse.json({ files: results });
}
