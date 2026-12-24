/**
 * The user's own AI keys. Encrypted with a key that macOS keeps in the Keychain, and only readable by Nova.
 * If the Mac can't encrypt, the key is not saved at all: never as plain text.
 */
import fs from "node:fs";
import path from "node:path";
import { app, safeStorage } from "electron";

const file = () => path.join(app.getPath("userData"), "keys.bin");

export function readKeys(): Record<string, string> {
  try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))); } catch { return {}; }
}

function write(d: Record<string, string>) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("This Mac could not lock the key in the Keychain, so Nova did not save it.");
  fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(d)), { mode: 0o600 });
}

export const saveKey = (provider: string, key: string) => write({ ...readKeys(), [provider]: key.trim() });
export function dropKey(provider: string) { const d = readKeys(); if (!(provider in d)) return; delete d[provider]; write(d); }
