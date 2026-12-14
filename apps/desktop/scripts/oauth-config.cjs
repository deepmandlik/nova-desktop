// Writes the public OAuth client IDs into the build so release apps can sign in. Secrets stay in CI env.
const fs = require("node:fs");
const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "APPLE_SERVICES_ID", "APPLE_REDIRECT_URI"];
const out = Object.fromEntries(keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
fs.mkdirSync("dist-electron", { recursive: true });
fs.writeFileSync("dist-electron/oauth.json", JSON.stringify(out));
console.log(`oauth.json: ${Object.keys(out).join(", ") || "none set"}`);
