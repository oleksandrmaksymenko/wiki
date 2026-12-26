import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { checkClaims, decodeIdToken, GOOGLE_TOKEN_URL } from "@/lib/google";
import { allowedDomain, findOrCreateGoogleUser, googleConfig, OAUTH_COOKIE } from "@/lib/googleAuth";
import { createSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const raw = store.get(OAUTH_COOKIE)?.value;
  store.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });

  function fail(error: string) {
    return NextResponse.redirect(new URL(`/login?error=${error}`, request.url));
  }

  const config = googleConfig();
  if (!config) return fail("google_not_configured");
  if (params.get("error")) return fail("google_cancelled");

  let saved: { state: string; nonce: string; verifier: string; next: string };
  try {
    saved = JSON.parse(raw ?? "");
  } catch {
    return fail("google_state");
  }
  const code = params.get("code");
  if (!code || !saved.state || params.get("state") !== saved.state) return fail("google_state");

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
    cache: "no-store",
  });
  if (!response.ok) return fail("google_token");
  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  if (!idToken) return fail("google_token");

  let claims;
  try {
    claims = decodeIdToken(idToken);
  } catch {
    return fail("google_token");
  }
  const problem = checkClaims(claims, { clientId: config.clientId, nonce: saved.nonce, domain: allowedDomain() });
  if (problem) return fail(problem === "domain" ? "google_domain" : "google_token");

  const user = await findOrCreateGoogleUser({ ...claims, email: claims.email! });
  await createSession(user.id);
  return NextResponse.redirect(new URL(user.created ? `/users/${user.username}` : saved.next, request.url));
}
