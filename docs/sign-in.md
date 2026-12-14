# Sign-in (Supabase Auth)

Nova signs users in through the Supabase project **nova-cloud** (`kctfsmrpieoenjuvvoyi`, Tokyo). Supabase only holds
the login and a `profiles` row (name, email, provider). Portfolios, keys and orders stay in SQLite on the Mac.
Users can also choose **Continue without an account**.

Flow: app → `signInWithOAuth` (PKCE) → system browser → Google/Apple → Supabase → `nova://auth-callback?code=…`
→ app exchanges the code; the session is stored encrypted with macOS safeStorage.

## One-time dashboard setup
1. Authentication → URL Configuration → **Redirect URLs**: add `nova://auth-callback`.
2. Authentication → Sign In / Providers → **Google**: enable, paste a Google OAuth client
   (Google Cloud → Credentials → OAuth client ID → *Web application*, authorized redirect URI
   `https://kctfsmrpieoenjuvvoyi.supabase.co/auth/v1/callback`).
3. **Apple**: enable, paste the Services ID, Team ID, Key ID and the .p8 key (Apple Developer → Identifiers →
   Services ID with Sign in with Apple, return URL `https://kctfsmrpieoenjuvvoyi.supabase.co/auth/v1/callback`).
   The Apple secret expires every 6 months; Supabase shows when.
