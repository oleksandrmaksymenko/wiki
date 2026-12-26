import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { SESSION_COOKIE } from "./sessionCookie";

const COOKIE = SESSION_COOKIE;
const MAX_AGE_SEC = 60 * 60 * 24 * 7;

export type SessionUser = {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + MAX_AGE_SEC * 1000);
  await db.insert(sessions).values({ id: hash(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function revokeSessions(userId: number, keepCurrent = false) {
  const token = keepCurrent ? (await cookies()).get(COOKIE)?.value : undefined;
  await db
    .delete(sessions)
    .where(token ? and(eq(sessions.userId, userId), ne(sessions.id, hash(token))) : eq(sessions.userId, userId));
}

export function passwordLoginEnabled() {
  return process.env.PASSWORD_LOGIN === "on";
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hash(token)));
  store.delete(COOKIE);
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hash(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);
  return row ?? null;
});

export async function requireUser(next = "/wiki"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || /[\\\x00-\x20]/.test(next.slice(0, 3))) return "/wiki";
  try {
    const url = new URL(next, "http://wiki.invalid");
    return url.origin === "http://wiki.invalid" ? url.pathname + url.search + url.hash : "/wiki";
  } catch {
    return "/wiki";
  }
}
