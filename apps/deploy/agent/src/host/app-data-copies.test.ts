import { describe, expect, it } from "vitest";
import {
  HOST_COMMAND_SECRET_PATHS,
  hostCommandSchema,
} from "~/features/apps/host-protocol";

import type { HostCall } from "./host-test-context";
import { uploadAppData, unpauseApps } from "./app-data-copies";
import { hostLaneOf } from "./host-commands";
import { createHostTestContext } from "./host-test-context";

const PASSPHRASE = "correct-horse-battery-staple-42";
const ERRORS_URL =
  "https://dokkr-backups.fsn1.your-objectstorage.com/data/s1/errors/2030-01-15T0130.tar.gpg?X-Amz-Signature=errsig";
const GIT_URL =
  "https://dokkr-backups.fsn1.your-objectstorage.com/data/s1/git/2030-01-15T0130.tar.gpg?X-Amz-Signature=gitsig";
const MOUNT = "/var/lib/docker/volumes/dokkr-data-errors/_data";
const GIT_MOUNT = "/var/lib/docker/volumes/dokkr-data-git/_data";
const DIR = "/var/lib/dokkr-agent/builds/b-1";
const GB = 1024 ** 3;

function command(copies = [{ appSlug: "errors", url: ERRORS_URL }]) {
  const parsed = hostCommandSchema.parse({
    type: "uploadAppData",
    copies,
    passphrase: PASSPHRASE,
    maxBytes: 4 * GB,
  });
  if (parsed.type !== "uploadAppData") throw new Error("Wrong type.");
  return parsed;
}

// A server with the errors app (SQLite in WAL mode) and the git app (no SQLite).
function scene(
  options: {
    folderBytes?: number;
    freeBytes?: number;
    respond?: (
      call: HostCall,
    ) => { code?: number; stderr?: string } | undefined;
    uploads?: (number | null)[];
    links?: Record<string, string>;
  } = {},
) {
  return createHostTestContext({
    uploads: options.uploads,
    links: options.links,
    sqlite: {
      [MOUNT]: [{ path: "db/errors.sqlite", sizeBytes: 50 * 1024 ** 2 }],
    },
    // No rollback journal exists while the app is paused.
    exists: (path) => !path.endsWith("-journal"),
    respond: (call) => {
      const scripted = options.respond?.(call);
      if (scripted) return scripted;
      if (call.args[0] === "volume" && call.args[1] === "inspect") {
        const slug = call.args.at(-1);
        if (slug === "dokkr-data-errors") return { stdout: `${MOUNT}\n` };
        if (slug === "dokkr-data-git") return { stdout: `${GIT_MOUNT}\n` };
        return { code: 1, stderr: "no such volume" };
      }
      if (call.command === "du") {
        return {
          stdout: `${options.folderBytes ?? 200 * 1024 ** 2}\t${call.args.at(-1)}\n`,
        };
      }
      if (call.command === "df") {
        return { stdout: `Avail\n${options.freeBytes ?? 20 * GB}\n` };
      }
      if (call.args[0] === "ps" && call.args.includes("status=running")) {
        return call.args.includes("label=dokkr.app=errors")
          ? { stdout: "errors-d1\nerrors-d2\n" }
          : { stdout: "" };
      }
      return undefined;
    },
  });
}

describe("uploadAppData", () => {
  it("keeps the URLs and passphrase sealed and runs in the build lane", () => {
    expect(HOST_COMMAND_SECRET_PATHS).toEqual(
      expect.arrayContaining(["copies", "passphrase"]),
    );
    expect(hostLaneOf(command())).toBe("build");
  });

  it("snapshots SQLite while the app is paused, archives the rest live and uploads only the gpg file", async () => {
    const host = scene();
    const output = await uploadAppData(host.ctx, command());

    expect(output).toEqual({
      kind: "appDataCopies",
      copies: [
        { appSlug: "errors", status: "uploaded", sizeBytes: 1234, error: null },
      ],
    });
    const lines = host.lines();
    const pause = lines.indexOf("docker pause errors-d1 errors-d2");
    const copy = lines.findIndex((line) => line.startsWith("cp "));
    const unpause = lines.indexOf("docker unpause errors-d1 errors-d2");
    expect(pause).toBeGreaterThan(-1);
    expect(copy).toBeGreaterThan(pause);
    expect(unpause).toBeGreaterThan(copy);
    // The tar starts after the app runs again.
    const tar = lines.findIndex((line) => line.startsWith("tar "));
    expect(tar).toBeGreaterThan(unpause);
    expect(lines[copy]).toBe(
      `cp --parents --no-dereference --preserve=all --sparse=always -- ${MOUNT}/db/errors.sqlite ${MOUNT}/db/errors.sqlite-wal ${DIR}/snapshot`,
    );

    expect(host.files.get(`${DIR}/exclude`)).toBeUndefined();
    const exclude = host.written.find((file) => file.path === `${DIR}/exclude`);
    expect(exclude?.content).toBe(
      "./db/errors.sqlite\n./db/errors.sqlite-wal\n./db/errors.sqlite-journal\n./db/errors.sqlite-shm\n",
    );
    const listed = host.written.find(
      (file) => file.path === `${DIR}/snapshot-files`,
    );
    expect(listed?.content).toBe("db/errors.sqlite\ndb/errors.sqlite-wal\n");

    const [pipe] = host.pipes;
    expect(pipe?.producer.line).toBe(
      `tar --create --file - --numeric-owner --sparse --anchored --no-wildcards --exclude-from ${DIR}/exclude --directory ${MOUNT} . --directory ${DIR}/snapshot${MOUNT} --verbatim-files-from --files-from ${DIR}/snapshot-files`,
    );
    expect(pipe?.consumer.line).toBe(
      `gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 --output ${DIR}/data.tar.gpg`,
    );
    // The passphrase reaches gpg on fd 3 only.
    expect(pipe?.secretFd3).toBe(`${PASSPHRASE}\n`);
    expect(lines.join("\n")).not.toContain(PASSPHRASE);
    expect(host.written.map((file) => file.content).join("\n")).not.toContain(
      PASSPHRASE,
    );
    expect(host.uploaded).toEqual([
      { url: ERRORS_URL, path: `${DIR}/data.tar.gpg` },
    ]);
    expect(host.removed).toContain(DIR);
  });

  it("leaves out a -wal file the app pointed at a host file", async () => {
    const host = scene({
      links: {
        [`${MOUNT}/db/errors.sqlite-wal`]: "/root/soroi/apps/deploy/.env",
      },
    });
    await uploadAppData(host.ctx, command());

    expect(host.lines().find((line) => line.startsWith("cp "))).toBe(
      `cp --parents --no-dereference --preserve=all --sparse=always -- ${MOUNT}/db/errors.sqlite ${DIR}/snapshot`,
    );
  });

  it("never pauses an app without SQLite files and archives its folder as it is", async () => {
    const host = scene();
    const output = await uploadAppData(
      host.ctx,
      command([{ appSlug: "git", url: GIT_URL }]),
    );

    expect(output.kind === "appDataCopies" && output.copies[0]?.status).toBe(
      "uploaded",
    );
    expect(host.lines().some((line) => line.includes("pause"))).toBe(false);
    expect(host.pipes[0]?.producer.line).toBe(
      `tar --create --file - --numeric-owner --sparse --directory ${GIT_MOUNT} .`,
    );
  });

  it("counts tar's 'file changed as we read it' as a copy", async () => {
    const host = scene({
      respond: (call) =>
        call.command === "tar"
          ? { code: 1, stderr: "tar: ./objects: file changed as we read it" }
          : undefined,
    });
    const output = await uploadAppData(
      host.ctx,
      command([{ appSlug: "git", url: GIT_URL }]),
    );
    expect(output.kind === "appDataCopies" && output.copies[0]?.status).toBe(
      "uploaded",
    );
  });

  it("skips a folder over the limit, a server short of disk and an app without a folder", async () => {
    const big = scene({ folderBytes: 5 * GB });
    expect(await uploadAppData(big.ctx, command())).toEqual({
      kind: "appDataCopies",
      copies: [
        {
          appSlug: "errors",
          status: "skipped",
          sizeBytes: 5 * GB,
          error:
            "The folder is 5.0 GB, over the 4.0 GB limit of locked copies.",
        },
      ],
    });
    expect(big.pipes).toEqual([]);
    expect(big.uploaded).toEqual([]);

    const full = scene({ freeBytes: GB });
    const short = await uploadAppData(full.ctx, command());
    expect(short.kind === "appDataCopies" && short.copies[0]).toMatchObject({
      status: "skipped",
      error: expect.stringContaining("free disk") as string,
    });
    expect(full.lines().some((line) => line.includes("pause"))).toBe(false);

    const none = scene();
    const missing = await uploadAppData(
      none.ctx,
      command([{ appSlug: "fresh", url: GIT_URL }]),
    );
    expect(missing.kind === "appDataCopies" && missing.copies[0]).toEqual({
      appSlug: "fresh",
      status: "skipped",
      sizeBytes: 0,
      error: "The app has no persistent folder on the server yet.",
    });
  });

  it("unpauses the app when the snapshot fails and goes on with the next app", async () => {
    const host = scene({
      respond: (call) =>
        call.command === "cp"
          ? { code: 1, stderr: `cp: no space near ${ERRORS_URL}` }
          : undefined,
    });
    const output = await uploadAppData(
      host.ctx,
      command([
        { appSlug: "errors", url: ERRORS_URL },
        { appSlug: "git", url: GIT_URL },
      ]),
    );
    expect(host.lines()).toContain("docker unpause errors-d1 errors-d2");
    expect(output.kind === "appDataCopies" && output.copies).toEqual([
      {
        appSlug: "errors",
        status: "failed",
        sizeBytes: 0,
        error: expect.stringContaining("[redacted]") as string,
      },
      { appSlug: "git", status: "uploaded", sizeBytes: 1234, error: null },
    ]);
    expect(JSON.stringify(output)).not.toContain("errsig");
    expect(host.removed).toContain(DIR);
  });

  it("fails a copy when gpg fails, tar breaks or the bucket refuses the upload", async () => {
    const gpg = scene({
      respond: (call) =>
        call.command === "gpg" ? { code: 2, stderr: "gpg: boom" } : undefined,
    });
    const gpgOut = await uploadAppData(gpg.ctx, command());
    expect(gpgOut.kind === "appDataCopies" && gpgOut.copies[0]).toMatchObject({
      status: "failed",
      error: "gpg exited with 2: gpg: boom",
    });
    expect(gpg.uploaded).toEqual([]);

    const tar = scene({
      respond: (call) =>
        call.command === "tar" ? { code: 2, stderr: "tar: fatal" } : undefined,
    });
    const tarOut = await uploadAppData(tar.ctx, command());
    expect(tarOut.kind === "appDataCopies" && tarOut.copies[0]).toMatchObject({
      status: "failed",
      error: "tar exited with 2: tar: fatal",
    });

    const refused = scene({ uploads: [403] });
    const refusedOut = await uploadAppData(refused.ctx, command());
    expect(
      refusedOut.kind === "appDataCopies" && refusedOut.copies[0],
    ).toMatchObject({ status: "failed", error: "The upload answered 403." });
  });
});

describe("unpauseApps", () => {
  it("unpauses app containers an interrupted snapshot left paused", async () => {
    const host = createHostTestContext({
      respond: (call) =>
        call.args.includes("status=paused")
          ? { stdout: "errors-d1\n" }
          : undefined,
    });
    await unpauseApps(host.ctx);
    expect(host.lines()).toEqual([
      "docker ps --filter label=dokkr.app --filter status=paused --format {{.Names}}",
      "docker unpause errors-d1",
    ]);
  });
});
