import "server-only";
import { NextResponse, type NextRequest } from "next/server";

export function clientIp(headers: Headers): string {
  if (process.env.TRUST_PROXY === "on") {
    const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (ip) return ip;
  }
  return headers.get("x-real-ip") ?? "local";
}

export function rejectCrossOrigin(request: NextRequest): NextResponse | null {
  const origin = request.headers.get("origin");
  const expected = process.env.APP_URL ? new URL(process.env.APP_URL).origin : request.nextUrl.origin;
  if (origin === expected) return null;
  return NextResponse.json({ error: "Запит з іншого сайту відхилено" }, { status: 403 });
}
