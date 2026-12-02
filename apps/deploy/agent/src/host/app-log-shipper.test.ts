import type { AppLogRequest } from "~/features/apps/host-protocol";
import { describe, expect, it } from "vitest";
import { appLogRequestSchema } from "~/features/apps/host-protocol";

import type { FollowStream, ProcessResult } from "../run-process";
import {
  createAppLogShipper,
  CURSORS_PATH,
  exitLine,
  normalizeTimestamp,
  parseContainers,
} from "./app-log-shipper";

const ID = "a".repeat(64);
const DEPLOYMENT = "11111111-2222-4333-8444-555555555555";

function psLine(
  overrides: Partial<Record<"id" | "name" | "state" | "slug", string>> = {},
) {
  return [
    overrides.id ?? ID,
    overrides.name ?? "shop-11111111",
    overrides.state ?? "running",
    overrides.slug ?? "shop",
    DEPLOYMENT,
  ].join("\t");
}

function setup(
  options: {
    ps?: string;
    env?: string[];
    inspect?: string | null;
    files?: Record<string, string>;
    failPosts?: number;
  } = {},
) {
  const files = new Map(Object.entries(options.files ?? {}));
  const followed: {
    args: string[];
    line: (stream: FollowStream, text: string) => void;
    exit: () => void;
    stopped: boolean;
  }[] = [];
  const posted: AppLogRequest[] = [];
  let failPosts = options.failPosts ?? 0;
  let ids = 0;
  let ps = options.ps ?? psLine();
  const shipper = createAppLogShipper({
    run: (_command, args) => {
      const result: Partial<ProcessResult> =
        args[0] === "ps"
          ? { stdout: ps }
          : args.includes("{{json .Config.Env}}")
            ? { stdout: JSON.stringify(options.env ?? []) }
            : options.inspect === null
              ? { code: 1, stderr: "No such container" }
              : { stdout: options.inspect ?? "exited 1 false" };
      return Promise.resolve({ code: 0, stdout: "", stderr: "", ...result });
    },
    follow: (_command, args, handlers) => {
      const follower = {
        args,
        line: handlers.onLine,
        exit: handlers.onExit,
        stopped: false,
      };
      followed.push(follower);
      return {
        stop: () => {
          follower.stopped = true;
        },
      };
    },
    files: {
      read: (path) => Promise.resolve(files.get(path) ?? null),
      write: (path, content) => {
        files.set(path, content);
        return Promise.resolve();
      },
      remove: (path) => {
        files.delete(path);
        return Promise.resolve();
      },
      realPath: (path) => Promise.resolve(path),
      symlinks: () => Promise.resolve([]),
    },
    post: (body) => {
      if (failPosts > 0) {
        failPosts -= 1;
        return Promise.reject(new Error("502 /api/agent/app-logs"));
      }
      posted.push(structuredClone(body));
      return Promise.resolve();
    },
    newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
    now: () => new Date("2026-11-23T12:00:00.000Z"),
    sleep: () => Promise.resolve(),
    log: () => undefined,
  });
  return {
    shipper,
    followed,
    posted,
    files,
    setPs: (next: string) => {
      ps = next;
    },
  };
}

// Lets the exit handler's inspect call settle.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("app log shipper", () => {
  it("follows a new container from its last 1000 lines and sends them with the deployment", async () => {
    const { shipper, followed, posted, files } = setup();
    await shipper.sweep();
    expect(followed[0]?.args).toEqual([
      "logs",
      "--follow",
      "--timestamps",
      "--tail",
      "1000",
      ID,
    ]);
    followed[0]?.line("stdout", "2026-11-23T11:59:58.1Z Listening on :3000");
    followed[0]?.line("stderr", "2026-11-23T11:59:59.25Z warn: slow query");
    await shipper.flush();

    expect(posted).toHaveLength(1);
    const body = posted[0];
    expect(appLogRequestSchema.safeParse(body).success).toBe(true);
    expect(body?.batches[0]).toMatchObject({
      appSlug: "shop",
      deploymentId: DEPLOYMENT,
      lines: [
        {
          at: "2026-11-23T11:59:58.100000000Z",
          stream: "stdout",
          text: "Listening on :3000",
        },
        {
          at: "2026-11-23T11:59:59.250000000Z",
          stream: "stderr",
          text: "warn: slow query",
        },
      ],
    });
    expect(JSON.parse(files.get(CURSORS_PATH) ?? "{}")).toEqual({
      [ID]: "2026-11-23T11:59:59.250000000Z",
    });
  });

  it("goes on after the saved cursor and skips lines it already sent", async () => {
    const cursor = "2026-11-23T11:59:59.250000000Z";
    const { shipper, followed, posted } = setup({
      files: { [CURSORS_PATH]: JSON.stringify({ [ID]: cursor }) },
    });
    await shipper.loadCursors();
    await shipper.sweep();
    expect(followed[0]?.args).toContain("--since");
    expect(followed[0]?.args).toContain(cursor);
    followed[0]?.line("stdout", "2026-11-23T11:59:59.25Z already sent");
    followed[0]?.line("stdout", "2026-11-23T12:00:00.5Z new line");
    await shipper.flush();
    expect(posted[0]?.batches[0]?.lines.map((line) => line.text)).toEqual([
      "new line",
    ]);
  });

  it("hides secret env values of the container", async () => {
    const { shipper, followed, posted } = setup({
      env: ["API_TOKEN=tok_live_123456", "NODE_ENV=production"],
    });
    await shipper.sweep();
    followed[0]?.line(
      "stdout",
      "2026-11-23T11:59:58Z token tok_live_123456 in production",
    );
    await shipper.flush();
    expect(posted[0]?.batches[0]?.lines[0]?.text).toBe(
      "token [redacted] in production",
    );
  });

  it("sends a failed request again with the same batch IDs", async () => {
    const { shipper, followed, posted } = setup({ failPosts: 1 });
    await shipper.sweep();
    followed[0]?.line("stdout", "2026-11-23T11:59:58Z one");
    expect(await shipper.flush()).toBe(false);
    followed[0]?.line("stdout", "2026-11-23T11:59:59Z two");
    expect(await shipper.flush()).toBe(true);
    expect(posted[0]?.batches[0]?.batchId).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
    expect(posted[0]?.batches[0]?.lines.map((line) => line.text)).toEqual([
      "one",
    ]);
    await shipper.flush();
    expect(posted[1]?.batches[0]?.lines.map((line) => line.text)).toEqual([
      "two",
    ]);
  });

  it("adds a line when the app crashes and follows it again after the restart", async () => {
    const { shipper, followed, posted } = setup({
      inspect: "restarting 1 false",
    });
    await shipper.sweep();
    followed[0]?.line("stderr", "2026-11-23T11:59:58Z TypeError: boom");
    followed[0]?.exit();
    await settle();
    await shipper.flush();
    expect(posted[0]?.batches[0]?.lines.at(-1)).toMatchObject({
      stream: "dokkr",
      level: "error",
      text: "The app crashed with exit code 1. Docker starts it again.",
    });
    await shipper.sweep();
    expect(followed).toHaveLength(2);
    expect(followed[1]?.args).toContain("2026-11-23T11:59:58.000000000Z");
  });

  it("says why when Soroi Deploy stopped the container, and sends its last lines", async () => {
    const { shipper, followed, posted } = setup();
    await shipper.sweep();
    shipper.expectStop("shop-11111111", "Stopped: a new version took over.");
    followed[0]?.line("stdout", "2026-11-23T11:59:59Z shutting down");
    followed[0]?.exit();
    await shipper.drain("shop-11111111");
    expect(posted[0]?.batches[0]?.lines.map((line) => line.text)).toEqual([
      "shutting down",
      "Stopped: a new version took over.",
    ]);
  });

  it("keeps the newest lines when an app prints too fast and says how many it skipped", async () => {
    const { shipper, followed, posted } = setup();
    await shipper.sweep();
    for (let index = 0; index < 2_010; index += 1) {
      const fraction = String(index).padStart(9, "0");
      followed[0]?.line(
        "stdout",
        `2026-11-23T11:59:58.${fraction}Z line ${index}`,
      );
    }
    await shipper.flush();
    const lines = posted[0]?.batches[0]?.lines ?? [];
    expect(lines[0]).toMatchObject({
      stream: "dokkr",
      text: "10 lines were skipped: the app printed faster than Soroi Deploy keeps logs.",
    });
    expect(lines[1]?.text).toBe("line 10");
    expect(lines.length).toBe(2_000);
    await shipper.flush();
    expect(posted[1]?.batches[0]?.lines.map((line) => line.text)).toEqual([
      "line 2009",
    ]);
  });

  it("forgets cursors of removed containers", async () => {
    const { shipper, followed, files, setPs } = setup();
    await shipper.sweep();
    followed[0]?.line("stdout", "2026-11-23T11:59:58Z hi");
    await shipper.flush();
    followed[0]?.exit();
    await settle();
    await shipper.flush();
    setPs("");
    await shipper.sweep();
    expect(JSON.parse(files.get(CURSORS_PATH) ?? "{}")).toEqual({});
  });
});

describe("parseContainers", () => {
  it("skips release containers and rows with bad values", () => {
    const rows = parseContainers(
      [
        psLine(),
        psLine({ id: "b".repeat(64), name: "shop-11111111-release" }),
        psLine({ id: "not-an-id" }),
        psLine({ id: "c".repeat(64), slug: "Bad Slug" }),
      ].join("\n"),
    );
    expect(rows.map((row) => row.name)).toEqual(["shop-11111111"]);
  });
});

describe("exitLine", () => {
  it.each([
    [
      "exited 137 true",
      "The app ran out of memory and was stopped (exit code 137).",
      "error",
    ],
    ["exited 0 false", "The app exited (exit code 0).", "warn"],
    ["exited 2 false", "The app crashed with exit code 2.", "error"],
  ])("%s", (inspect, text, level) => {
    expect(exitLine(inspect)).toEqual({ text, level });
  });

  it("says nothing while the container runs", () => {
    expect(exitLine("running 0 false")).toBeNull();
  });
});

describe("normalizeTimestamp", () => {
  it("pads the fraction to nine digits", () => {
    expect(normalizeTimestamp("2026-11-23T12:00:00Z")).toBe(
      "2026-11-23T12:00:00.000000000Z",
    );
    expect(normalizeTimestamp("2026-11-23T12:00:00.123456789Z")).toBe(
      "2026-11-23T12:00:00.123456789Z",
    );
    expect(normalizeTimestamp("yesterday")).toBeNull();
  });
});
