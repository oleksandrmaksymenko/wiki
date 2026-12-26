export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export type GoogleClaims = {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  hd?: string;
  name?: string;
  picture?: string;
};

export function decodeIdToken(idToken: string): GoogleClaims {
  const part = idToken.split(".")[1];
  if (!part) throw new Error("bad id_token");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

export type ClaimsError = "invalid_token" | "email_unverified" | "domain";

export function checkClaims(
  claims: GoogleClaims,
  options: { clientId: string; nonce: string; domain: string; now?: number },
): ClaimsError | null {
  const now = Math.floor((options.now ?? Date.now()) / 1000);
  if (!GOOGLE_ISSUERS.has(claims.iss) || claims.aud !== options.clientId || !claims.sub || claims.exp < now || claims.nonce !== options.nonce) {
    return "invalid_token";
  }
  if (!claims.email || claims.email_verified !== true) return "email_unverified";
  const domain = options.domain.toLowerCase();
  if (claims.hd?.toLowerCase() !== domain || !claims.email.toLowerCase().endsWith(`@${domain}`)) return "domain";
  return null;
}

export function usernameBase(email: string): string {
  const base = email
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  if (base.length >= 3) return base;
  return base ? `user_${base}` : "user";
}
