# Sign in with Apple relay

Apple only redirects to an **https** URL and sends the result as a form POST, so a desktop app needs a tiny relay
that turns the POST into a `nova://auth/apple?...` link. It stores nothing.

1. Apple Developer → Identifiers → **Services ID** (e.g. `app.nova.signin`), enable Sign in with Apple,
   add your relay domain and return URL (e.g. `https://auth.example.com/apple`).
2. Deploy this Cloudflare Worker (or any serverless function) at that URL:

```js
export default {
  async fetch(req) {
    if (req.method !== "POST") return new Response("ok");
    const f = await req.formData();
    const q = new URLSearchParams({ id_token: f.get("id_token") ?? "", state: f.get("state") ?? "", user: f.get("user") ?? "" });
    return Response.redirect(`nova://auth/apple?${q}`, 302);
  },
};
```

3. Set `APPLE_SERVICES_ID` and `APPLE_REDIRECT_URI` in `apps/desktop/.env` (dev) or as repository secrets (release).
The app checks the token's signature against Apple's public keys, the audience, expiry, state and nonce.

## Google
Google Cloud Console → Credentials → OAuth client ID → **Desktop app**. Set `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` (Google treats desktop secrets as non-confidential; PKCE protects the flow).
