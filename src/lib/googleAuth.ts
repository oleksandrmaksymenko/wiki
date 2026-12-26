import "server-only";
import { eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { type GoogleClaims, usernameBase } from "./google";

export const OAUTH_COOKIE = "wiki_google_oauth";

export function allowedDomain() {
  return (process.env.GOOGLE_ALLOWED_DOMAIN || "alldigitalads.com").toLowerCase();
}

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;
  if (!clientId || !clientSecret || !appUrl) return null;
  return { clientId, clientSecret, redirectUri: new URL("/api/auth/google/callback", appUrl).toString(), appUrl };
}

export function googleImportConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const apiKey = process.env.GOOGLE_API_KEY;
  const appId = process.env.GOOGLE_PROJECT_NUMBER;
  if (!clientId || !apiKey || !appId) return null;
  return { clientId, apiKey, appId, domain: allowedDomain() };
}
export type GoogleImportConfig = NonNullable<ReturnType<typeof googleImportConfig>>;

export async function findOrCreateGoogleUser(claims: GoogleClaims & { email: string }) {
  const email = claims.email.toLowerCase();
  const [existing] = await db
    .select({ id: users.id, username: users.username, googleSub: users.googleSub })
    .from(users)
    .where(or(eq(users.googleSub, claims.sub), eq(users.email, email)))
    .limit(1);

  if (existing) {
    if (existing.googleSub !== claims.sub) {
      await db.update(users).set({ googleSub: claims.sub }).where(eq(users.id, existing.id));
    }
    return { id: existing.id, username: existing.username, created: false };
  }

  const base = usernameBase(email);
  const taken = new Set(
    (await db.select({ username: users.username }).from(users).where(like(users.username, `${base}%`))).map((row) => row.username),
  );
  let username = base;
  for (let suffix = 2; taken.has(username); suffix++) username = `${base}${suffix}`;

  const [user] = await db
    .insert(users)
    .values({
      username,
      email,
      displayName: (claims.name || email.split("@")[0]).slice(0, 64),
      avatarUrl: claims.picture ?? null,
      googleSub: claims.sub,
      passwordHash: null,
    })
    .returning({ id: users.id, username: users.username });
  return { ...user, created: true };
}
