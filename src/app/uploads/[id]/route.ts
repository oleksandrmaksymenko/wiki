import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";

export async function GET(_req: Request, ctx: RouteContext<"/uploads/[id]">) {
  await connection();
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const [file] = await db
    .select({ data: uploads.data, mime: uploads.mime, filename: uploads.filename })
    .from(uploads)
    .where(eq(uploads.id, id))
    .limit(1);
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.data.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.filename || id)}`,
    },
  });
}
