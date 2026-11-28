#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Auth, CORE } from "./index.js";

const CANDIDATES = [
  "src/auth.ts",
  "src/lib/auth.ts",
  "src/server/auth.ts",
  "lib/auth.ts",
  "server/auth.ts",
  "app/auth.ts",
  "auth.ts",
  "src/auth.js",
  "lib/auth.js",
];

const usage = `Usage: kaarel-auth <doctor|migrate|secret> [path to the file that exports auth]

  doctor   Checks the config and prints the redirect URIs to register.
  migrate  Applies pending migrations (for migrate: "manual").
  secret   Prints a new random AUTH_SECRET.

Without a path it looks in: ${CANDIDATES.join(", ")}.
Run it with Bun: bunx --bun kaarel-auth doctor`;

async function loadAuth(file: string): Promise<Auth> {
  const module = (await import(pathToFileURL(resolve(file)).href)) as Record<string, unknown>;
  const found = Object.values(module).find((value) => !!value && typeof value === "object" && CORE in value);
  if (!found) throw new Error(`${file} exports no object made by createAuth().`);
  return found as Auth;
}

/** `bunx` and `npx` do not load the app's .env for package binaries. Values already set win. */
function loadDotEnv(path = ".env"): void {
  let text: string;
  try {
    text = readFileSync(resolve(path), "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || process.env[match[1]!] !== undefined) continue;
    let value = match[2]!;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    process.env[match[1]!] = value;
  }
}

loadDotEnv();
const [command, given] = process.argv.slice(2);
const file = given ?? CANDIDATES.find((candidate) => existsSync(resolve(candidate))) ?? "src/auth.ts";

if (command === "secret") {
  const { randomBytes } = await import("node:crypto");
  console.log(randomBytes(32).toString("base64url"));
} else if (command === "doctor") {
  const auth = await loadAuth(file);
  const checks = await auth.doctor();
  for (const check of checks) console.log(`${{ ok: "✓", warn: "!", error: "✗" }[check.level]} ${check.message}`);
  process.exit(checks.some((check) => check.level === "error") ? 1 : 0);
} else if (command === "migrate") {
  const auth = await loadAuth(file);
  const applied = await auth.migrate();
  console.log(applied.length ? `Applied migrations: ${applied.join(", ")}` : "No pending migrations.");
  process.exit(0);
} else {
  console.log(usage);
  process.exit(command ? 1 : 0);
}
