import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { repoRoot } from "./paths";

declare module "vitest" {
  export interface ProvidedContext {
    plaingitBin: string;
    pgitBin: string;
    tlsCert: string;
    tlsKey: string;
  }
}

// Builds the server and the pgit CLI once (unless PLAINGIT_BIN and PGIT_BIN point at builds), and makes one self-signed certificate for the fake https hosts.
export default function setup(project: TestProject) {
  const shared = mkdtempSync(join(tmpdir(), "plaingit-acc-shared-"));

  let plaingitBin = process.env.PLAINGIT_BIN ?? "";
  if (!plaingitBin) {
    // Vitest sets NODE_ENV=test, which would make Vite build the development React.
    execFileSync("pnpm", ["build"], { cwd: repoRoot, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" } });
    plaingitBin = join(repoRoot, "target", "release", "plaingit");
  }
  if (!existsSync(plaingitBin)) throw new Error(`plaingit binary not found at ${plaingitBin}`);

  let pgitBin = process.env.PGIT_BIN ?? "";
  if (!pgitBin) {
    execFileSync("cargo", ["build", "--release", "--quiet", "-j", "2", "-p", "pgit"], { cwd: repoRoot, stdio: "inherit" });
    pgitBin = join(repoRoot, "target", "release", "pgit");
  }
  if (!existsSync(pgitBin)) throw new Error(`pgit binary not found at ${pgitBin}`);

  const tlsCert = join(shared, "cert.pem");
  const tlsKey = join(shared, "key.pem");
  const conf = join(shared, "openssl.cnf");
  writeFileSync(
    conf,
    "[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=127.0.0.1\n" +
      "[ext]\nsubjectAltName=IP:127.0.0.1,DNS:localhost\nbasicConstraints=critical,CA:TRUE\nkeyUsage=digitalSignature,keyCertSign\n",
  );
  execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes",
    "-days", "2", "-keyout", tlsKey, "-out", tlsCert, "-config", conf], { stdio: "ignore" });

  project.provide("plaingitBin", plaingitBin);
  project.provide("pgitBin", pgitBin);
  project.provide("tlsCert", tlsCert);
  project.provide("tlsKey", tlsKey);

  return () => rmSync(shared, { recursive: true, force: true });
}
