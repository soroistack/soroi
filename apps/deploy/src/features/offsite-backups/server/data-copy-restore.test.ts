import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hostCommandSchema } from "~/features/apps/host-protocol";
import { restoreDataCopy } from "~/features/offsite-backups/server/data-copy-restore";

import type { HostContext } from "../../../../agent/src/host/host-context";
import { nodeFiles } from "../../../../agent/src/agent-context";
import { uploadAppData } from "../../../../agent/src/host/app-data-copies";
import { findSqliteFiles } from "../../../../agent/src/host/host-context";
import { runPipe, runProcess } from "../../../../agent/src/run-process";

const PASSPHRASE = "restore-drill-passphrase-0123456789";
const MOUNT = "/var/lib/docker/volumes/dokkr-data-errors/_data";
const SERVER = "0b6c8f4e-2222-4333-8444-555566667777";
const KEY = `data/${SERVER}/errors/2031-03-10T0130.tar.gpg`;
const config = {
  s3: {
    endpoint: "https://fsn1.your-objectstorage.com",
    region: "fsn1",
    accessKey: "AKTEST",
    secretKey: "secret",
    uriStyle: "host" as const,
  },
  bucket: "dokkr-test-backups",
  passphrase: PASSPHRASE,
};

// The agent's real archive step (tar, cp, gpg) on a real folder. Only Docker is faked: the
// volume's mountpoint maps to a temp folder and pause/unpause do nothing.
function realHost(root: string, sealedCopy: string): HostContext {
  const map = (value: string) => value.replaceAll(MOUNT, root);
  let dirs = 0;
  return {
    run: (command, args, options) => {
      if (command === "docker") {
        return Promise.resolve({
          code: 0,
          stdout: args[0] === "volume" ? `${MOUNT}\n` : "",
          stderr: "",
        });
      }
      return runProcess(command, args.map(map), options);
    },
    runPipe: (producer, consumer, options) =>
      runPipe(
        { ...producer, args: producer.args.map(map) },
        { ...consumer, args: consumer.args.map(map) },
        options,
      ),
    files: { ...nodeFiles, realPath: (path) => nodeFiles.realPath(map(path)) },
    now: () => new Date(),
    sleep: () => Promise.resolve(),
    log: () => undefined,
    makeTempDir: async () => {
      dirs += 1;
      const dir = join(root, "..", `work-${dirs}`);
      await mkdir(dir, { mode: 0o700 });
      return dir;
    },
    httpStatus: () => Promise.resolve(200),
    postLog: () => Promise.resolve(),
    schedule: () => () => undefined,
    resources: () => ({ memoryBytes: 2 ** 32, cpus: 2 }),
    askpassPath: "/usr/local/bin/dokkr-agent",
    putFile: async (_url, path) => {
      await copyFile(path, sealedCopy);
      return { status: 200, sizeBytes: (await readFile(path)).length };
    },
    moveFiles: {
      send: () => Promise.resolve({ status: 500, sizeBytes: 0 }),
      fetch: () => Promise.resolve({ status: 500, sizeBytes: 0 }),
    },
    findSqliteFiles: (dir) => findSqliteFiles(map(dir)),
  };
}

// Serves the uploaded copy for the presigned GET of KEY, like the bucket would.
function bucket(sealedCopy: string): typeof globalThis.fetch {
  return async (input) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    if (
      url.host !== "dokkr-test-backups.fsn1.your-objectstorage.com" ||
      url.pathname !== `/${KEY}` ||
      !url.searchParams.get("X-Amz-Signature")
    ) {
      return new Response("NoSuchKey", { status: 404 });
    }
    return new Response(await readFile(sealedCopy));
  };
}

describe("restoring a locked folder copy", () => {
  let base = "";
  let live = "";
  let sealedCopy = "";
  let writer: DatabaseSync | null = null;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "dokkr-data-copy-"));
    live = join(base, "live");
    sealedCopy = join(base, "uploaded.tar.gpg");
    await mkdir(join(live, "repos/site.git/refs/heads"), { recursive: true });
    await writeFile(
      join(live, "repos/site.git/HEAD"),
      "ref: refs/heads/main\n",
    );
    await writeFile(
      join(live, "repos/site.git/refs/heads/main"),
      "a".repeat(40),
    );
    await writeFile(join(live, "-odd name.txt"), "kept\n");
    // A WAL database whose last commit lives only in the -wal file: the writer stays open.
    writer = new DatabaseSync(join(live, "errors.db"));
    writer.exec("PRAGMA journal_mode = WAL");
    writer.exec("PRAGMA wal_autocheckpoint = 0");
    writer.exec("CREATE TABLE event (id INTEGER PRIMARY KEY, body TEXT)");
    writer.exec("INSERT INTO event (body) VALUES ('first'), ('second')");

    const command = hostCommandSchema.parse({
      type: "uploadAppData",
      copies: [{ appSlug: "errors", url: `https://example.test/${KEY}` }],
      passphrase: PASSPHRASE,
      maxBytes: 2 ** 30,
    });
    if (command.type !== "uploadAppData") throw new Error("Wrong command.");
    const output = await uploadAppData(realHost(live, sealedCopy), command);
    expect(output).toMatchObject({
      kind: "appDataCopies",
      copies: [{ appSlug: "errors", status: "uploaded", error: null }],
    });
  });

  afterAll(async () => {
    writer?.close();
    await rm(base, { recursive: true, force: true });
  });

  it("uploads only ciphertext", async () => {
    const sealed = await readFile(sealedCopy);
    expect(sealed.includes(Buffer.from("refs/heads/main"))).toBe(false);
    expect(sealed.includes(Buffer.from("SQLite format 3"))).toBe(false);
  });

  it("fetches, decrypts and unpacks the copy into a new folder with the SQLite data", async () => {
    const target = join(base, "restored");
    const result = await restoreDataCopy(
      { config, key: KEY, target },
      { fetch: bucket(sealedCopy) },
    );
    expect(result).toMatchObject({ ok: true, target });
    expect(await readFile(join(target, "repos/site.git/HEAD"), "utf8")).toBe(
      "ref: refs/heads/main\n",
    );
    expect(await readFile(join(target, "-odd name.txt"), "utf8")).toBe(
      "kept\n",
    );
    // The snapshot replaced the live database files, and no -shm came along.
    const names = await readdir(target);
    expect(names.filter((name) => name.startsWith("errors.db")).sort()).toEqual(
      ["errors.db", "errors.db-wal"],
    );
    const restored = new DatabaseSync(join(target, "errors.db"), {
      readOnly: true,
    });
    try {
      expect(
        restored.prepare("SELECT body FROM event ORDER BY id").all(),
      ).toEqual([{ body: "first" }, { body: "second" }]);
      expect(restored.prepare("PRAGMA integrity_check").get()).toEqual({
        integrity_check: "ok",
      });
    } finally {
      restored.close();
    }
    // The work folder with the encrypted download is gone.
    expect(
      (await readdir(base)).filter((name) => name.startsWith(".data-copy-")),
    ).toEqual([]);
  });

  it("never writes into an existing folder and refuses other keys", async () => {
    expect(
      await restoreDataCopy(
        { config, key: KEY, target: live },
        { fetch: bucket(sealedCopy) },
      ),
    ).toMatchObject({ ok: false, reason: "target_in_use" });
    expect(
      await restoreDataCopy(
        {
          config,
          key: "postgres/x/shop/2031-03-10T0130.dump.gpg",
          target: join(base, "x"),
        },
        { fetch: bucket(sealedCopy) },
      ),
    ).toMatchObject({ ok: false, reason: "bad_key" });
  });

  it("leaves no folder behind when the passphrase is wrong or the copy is missing", async () => {
    const target = join(base, "wrong");
    const wrong = await restoreDataCopy(
      {
        config: { ...config, passphrase: "not-the-passphrase-0123456789" },
        key: KEY,
        target,
      },
      { fetch: bucket(sealedCopy) },
    );
    expect(wrong).toMatchObject({ ok: false, reason: "unpack" });
    expect(JSON.stringify(wrong)).not.toContain("not-the-passphrase");
    expect((await readdir(base)).includes("wrong")).toBe(false);

    const missing = await restoreDataCopy(
      { config, key: `data/${SERVER}/errors/2031-03-11T0130.tar.gpg`, target },
      { fetch: bucket(sealedCopy) },
    );
    expect(missing).toEqual({
      ok: false,
      reason: "download",
      message: "The bucket answered 404.",
    });
  });
});
