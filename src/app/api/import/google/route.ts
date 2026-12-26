import { NextResponse, type NextRequest } from "next/server";
import { importFromGoogle, ImportError } from "@/lib/googleImport";
import { rejectCrossOrigin } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Увійдіть, щоб імпортувати" }, { status: 401 });
  if (Number(request.headers.get("content-length")) > 8192) {
    return NextResponse.json({ error: "Завеликий запит" }, { status: 413 });
  }
  const body = (await request.json().catch(() => null)) as { fileId?: unknown; accessToken?: unknown } | null;
  if (typeof body?.fileId !== "string" || typeof body.accessToken !== "string") {
    return NextResponse.json({ error: "Потрібні fileId і accessToken" }, { status: 400 });
  }
  try {
    return NextResponse.json(await importFromGoogle(body.fileId, body.accessToken, user.id));
  } catch (error) {
    if (error instanceof ImportError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Google import failed", error);
    return NextResponse.json({ error: "Не вдалося імпортувати файл" }, { status: 500 });
  }
}
