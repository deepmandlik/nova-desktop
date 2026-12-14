// Lets a release point at another Supabase project via CI env. Defaults live in electron/auth.ts.
const fs = require("node:fs");
const keys = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"];
const out = Object.fromEntries(keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
fs.mkdirSync("dist-electron", { recursive: true });
fs.writeFileSync("dist-electron/oauth.json", JSON.stringify(out));
console.log(`oauth.json: ${Object.keys(out).join(", ") || "defaults"}`);
