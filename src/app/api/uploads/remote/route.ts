import { NextResponse, type NextRequest } from "next/server";
import { rejectCrossOrigin } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { fetchRemoteImage, saveImage, UploadError } from "@/lib/uploads";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Увійдіть, щоб завантажувати файли" }, { status: 401 });
  if (Number(request.headers.get("content-length")) > 8192) {
    return NextResponse.json({ error: "Завеликий запит" }, { status: 413 });
  }
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  if (typeof body?.url !== "string") return NextResponse.json({ error: "Немає url" }, { status: 400 });

  try {
    const data = await fetchRemoteImage(body.url);
    return NextResponse.json({ url: await saveImage(data, "", user.id) });
  } catch (error) {
    const message = error instanceof UploadError ? error.message : "Не вдалося завантажити зображення";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
