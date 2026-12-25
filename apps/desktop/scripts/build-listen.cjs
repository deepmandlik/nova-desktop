// Builds the small speech program (native/listen.swift). Only a Mac can build or use it.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"), path = require("node:path");
if (process.platform !== "darwin") { console.log("speech: skipped, not a Mac"); process.exit(0); }
const src = path.join(__dirname, "../native/listen.swift"), out = path.join(__dirname, "../build/bin/nova-listen");
if (fs.existsSync(out) && fs.statSync(out).mtimeMs > fs.statSync(src).mtimeMs) process.exit(0);
fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync("swiftc", ["-O", "-target", "arm64-apple-macos13.0", src, "-o", out], { stdio: "inherit" });
