import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { METRICS_QUERIES } from "~/features/databases/engines/postgres/sql";

import { nodeFiles } from "../../agent/src/agent-context";
import {
  COPY_DIR,
  restoreCopy,
  uploadCopy,
} from "../../agent/src/database-copy";
import { appendFromUrl, putFile } from "../../agent/src/presigned-files";
import { runPipe, runProcess } from "../../agent/src/run-process";
import { createTestContext } from "../../agent/src/test-context";

vi.mock("~/features/databases/agent-protocol", async (original) => ({
  ...(await original<object>()),
  BACKUP_PART_BYTES: 64 * 1024,
}));

const run = promisify(execFile);
const hasPostgres = ["initdb", "postgres", "pg_dumpall", "psql", "gpg"].every(
  (name) => existsSync(`/usr/bin/${name}`),
);

describe.skipIf(!hasPostgres)("nightly copy (local Postgres)", () => {
  const passphrase = randomBytes(32).toString("base64url");
  const objects = new Map<string, Buffer>();
  const stops: (() => Promise<unknown>)[] = [];
  let dir = "";
  let base = "";

  const store = createServer((request, response) => {
    const key = request.url ?? "";
    if (request.method === "GET") {
      const body = objects.get(key);
      response.statusCode = body ? 200 : 404;
      response.end(body);
      return;
    }
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      response.statusCode = request.headers["content-md5"] ? 200 : 400;
      objects.set(key, Buffer.concat(chunks));
      response.end();
    });
  });

  async function startCluster(name: string) {
    const data = join(dir, name);
    await run("initdb", ["-D", data, "-U", "postgres", "--auth=trust"]);
    const server = spawn(
      "postgres",
      ["-D", data, "-k", data, "-c", "listen_addresses=", "-c", "fsync=off"],
      { stdio: "ignore" },
    );
    stops.push(async () => {
      server.kill("SIGINT");
      await once(server, "exit");
    });
    await vi.waitFor(() => query(data, "SELECT 1"), { timeout: 30_000 });
    return data;
  }

  async function query(socket: string, sql: string, database = "postgres") {
    const { stdout } = await run("psql", [
      ...["-X", "-A", "-t", "-v", "ON_ERROR_STOP=1"],
      ...["-h", socket, "-U", "postgres", "-d", database, "-c", sql],
    ]);
    return stdout.trim();
  }

  function contextFor(socket: string) {
    const { ctx } = createTestContext();
    const local = (value: string) => value.replace(COPY_DIR, join(dir, "copy"));
    const step = <T extends { command: string; args: string[] }>(input: T) => {
      const [command = "", ...args] =
        input.command === "runuser"
          ? [...input.args.slice(3), "-h", socket, "-U", "postgres"]
          : [input.command, ...input.args];
      return { ...input, command, args: args.map(local) };
    };
    return {
      ...ctx,
      files: {
        ...nodeFiles,
        remove: (path: string) => nodeFiles.remove(local(path)),
      },
      run: (command: string, args: string[]) =>
        runProcess(command, args.map(local)),
      runPipe: ((producer, consumer, options) =>
        runPipe(step(producer), step(consumer), options)) as typeof runPipe,
      putFile: ((url, path, range) =>
        putFile(url, local(path), range)) as typeof putFile,
      appendFromUrl: (url: string, path: string) =>
        appendFromUrl(url, local(path)),
    };
  }

  const urls = (count: number) =>
    Array.from({ length: count }, (_, part) => `${base}/copy.part${part}`);

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "dokkr-copy-"));
    store.listen(0, "127.0.0.1");
    await once(store, "listening");
    base = `http://127.0.0.1:${(store.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    for (const stop of stops) await stop();
    store.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("brings every role, database and row into a new cluster, and nothing readable into the bucket", async () => {
    const source = await startCluster("source");
    await query(
      source,
      "CREATE ROLE app_admin LOGIN CREATEDB CREATEROLE PASSWORD 'old-password'",
    );
    await query(source, "CREATE DATABASE app OWNER app_admin");
    await query(
      source,
      "SET ROLE app_admin; CREATE TABLE orders (id int PRIMARY KEY, note text); INSERT INTO orders SELECT i, 'plain-marker-' || md5(i::text) FROM generate_series(1, 20000) i",
      "app",
    );

    const output = await uploadCopy(contextFor(source), {
      urls: urls(32).join("\n"),
      passphrase,
    });
    if (output.kind !== "backup") throw new Error("Wrong output.");
    expect(output.parts).toBeGreaterThan(1);
    expect(objects.size).toBe(output.parts);
    const stored = Buffer.concat([...objects.values()]);
    expect(stored).toHaveLength(output.sizeBytes);
    expect(stored.includes("plain-marker")).toBe(false);
    expect(existsSync(join(dir, "copy"))).toBe(false);

    const target = await startCluster("target");
    const copy = { urls: urls(output.parts).join("\n"), passphrase };
    await expect(
      restoreCopy(contextFor(target), { ...copy, passphrase: "wrong" }),
    ).rejects.toThrow(/gpg failed/);
    await restoreCopy(contextFor(target), copy);
    expect(
      await query(target, "SELECT count(*), max(note) FROM orders", "app"),
    ).toBe(
      await query(source, "SELECT count(*), max(note) FROM orders", "app"),
    );
    const secret =
      "SELECT rolpassword FROM pg_authid WHERE rolname = 'app_admin'";
    expect(await query(target, secret)).toBe(await query(source, secret));
    expect(await query(target, METRICS_QUERIES.userTables, "app")).toBe(
      "public|orders",
    );

    await expect(restoreCopy(contextFor(target), copy)).rejects.toThrow(
      /already exists/,
    );
  });

  it("fails when a part is missing", async () => {
    const empty = await startCluster("empty");
    await expect(
      restoreCopy(contextFor(empty), {
        urls: `${base}/missing`,
        passphrase,
      }),
    ).rejects.toThrow(/404/);
    await expect(
      restoreCopy(contextFor(empty), {
        urls: urls(1).join("\n"),
        passphrase,
      }),
    ).rejects.toThrow(/gpg failed/);
  });
});
