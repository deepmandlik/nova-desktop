/**
 * Sign in with Google and Apple, without any Nova server.
 * Google: OAuth 2.0 for desktop apps — system browser, PKCE, loopback redirect on 127.0.0.1.
 * Apple:  Sign in with Apple JS flow with a Services ID. Apple only redirects to https, so a tiny relay
 *         (docs/apple-signin-relay.md) forwards the form_post to nova://auth/apple. The id_token signature
 *         is verified here against Apple's public keys.
 */
import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import http from "node:http";
import { shell } from "electron";

export type SignedInUser = { id: string; provider: "google" | "apple"; email?: string; name?: string };

const b64url = (b: Buffer) => b.toString("base64url");
const decode = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());

export function configured() {
  return {
    google: Boolean(process.env.GOOGLE_CLIENT_ID),
    apple: Boolean(process.env.APPLE_SERVICES_ID && process.env.APPLE_REDIRECT_URI),
  };
}

export async function signInWithGoogle(): Promise<SignedInUser> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("Google sign-in is not configured (GOOGLE_CLIENT_ID)");
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const state = b64url(randomBytes(16));

  const { code, redirect } = await new Promise<{ code: string; redirect: string }>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://127.0.0.1");
      if (u.pathname !== "/callback") return void res.end();
      res.setHeader("Content-Type", "text/html");
      res.end("<html><body style='font-family:-apple-system;padding:40px'>Signed in. You can close this tab and return to Nova.</body></html>");
      server.close();
      if (u.searchParams.get("state") !== state) return reject(new Error("state mismatch"));
      const c = u.searchParams.get("code");
      c ? resolve({ code: c, redirect }) : reject(new Error(u.searchParams.get("error") ?? "no code"));
    });
    let redirect = "";
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      redirect = `http://127.0.0.1:${port}/callback`;
      const q = new URLSearchParams({
        client_id: clientId, redirect_uri: redirect, response_type: "code", scope: "openid email profile",
        code_challenge: challenge, code_challenge_method: "S256", state, prompt: "select_account",
      });
      shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
    });
    setTimeout(() => { server.close(); reject(new Error("sign-in timed out")); }, 5 * 60_000);
  });

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId, client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", code, code_verifier: verifier,
      grant_type: "authorization_code", redirect_uri: redirect,
    }),
  });
  if (!r.ok) throw new Error(`Google token exchange failed (${r.status})`);
  const claims = decode((await r.json()).id_token);
  return { id: `google|${claims.sub}`, provider: "google", email: claims.email, name: claims.name };
}

let applePending: { state: string; nonce: string; resolve: (u: SignedInUser) => void; reject: (e: Error) => void } | null = null;

export function signInWithApple(): Promise<SignedInUser> {
  const clientId = process.env.APPLE_SERVICES_ID, redirect = process.env.APPLE_REDIRECT_URI;
  if (!clientId || !redirect) throw new Error("Apple sign-in is not configured (APPLE_SERVICES_ID, APPLE_REDIRECT_URI)");
  const state = b64url(randomBytes(16)), nonce = b64url(randomBytes(16));
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: "code id_token", response_mode: "form_post",
    scope: "name email", state, nonce: createHash("sha256").update(nonce).digest("hex"),
  });
  shell.openExternal(`https://appleid.apple.com/auth/authorize?${q}`);
  return new Promise((resolve, reject) => {
    applePending = { state, nonce, resolve, reject };
    setTimeout(() => applePending?.reject(new Error("sign-in timed out")), 5 * 60_000);
  });
}

async function verifyApple(idToken: string, clientId: string, nonce: string) {
  const [h, p, s] = idToken.split(".");
  const header = JSON.parse(Buffer.from(h, "base64url").toString());
  const keys = (await (await fetch("https://appleid.apple.com/auth/keys")).json()).keys as Array<{ kid: string }>;
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("unknown Apple key");
  const ok = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk as never, format: "jwk" }), Buffer.from(s, "base64url"));
  const c = decode(idToken);
  if (!ok || c.iss !== "https://appleid.apple.com" || c.aud !== clientId || c.exp * 1000 < Date.now()) throw new Error("Apple token invalid");
  if (c.nonce !== createHash("sha256").update(nonce).digest("hex")) throw new Error("Apple nonce mismatch");
  return c;
}

/** Called with nova://auth/apple?id_token=…&state=…&user=… from the relay. */
export async function handleAppleCallback(url: string) {
  if (!applePending) return;
  const p = applePending;
  applePending = null;
  try {
    const u = new URL(url);
    if (u.searchParams.get("state") !== p.state) throw new Error("state mismatch");
    const claims = await verifyApple(u.searchParams.get("id_token") ?? "", process.env.APPLE_SERVICES_ID ?? "", p.nonce);
    const extra = u.searchParams.get("user") ? JSON.parse(u.searchParams.get("user")!) : {};
    const name = extra.name ? `${extra.name.firstName ?? ""} ${extra.name.lastName ?? ""}`.trim() : undefined;
    p.resolve({ id: `apple|${claims.sub}`, provider: "apple", email: claims.email, name });
  } catch (e) {
    p.reject(e as Error);
  }
}
