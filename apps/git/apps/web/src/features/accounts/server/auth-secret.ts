import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { env } from "~/platform/env";

// The cookie signing secret lives in the data folder, so sessions survive a restart. It is made on first start.
export function authSecret() {
  const path = join(resolve(env.PLAINGIT_DATA), "auth_secret");
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    const secret = randomBytes(32).toString("base64url");
    try {
      writeFileSync(path, secret, { mode: 0o600, flag: "wx" });
      return secret;
    } catch {
      // Another process wrote it first.
      return readFileSync(path, "utf8").trim();
    }
  }
}
