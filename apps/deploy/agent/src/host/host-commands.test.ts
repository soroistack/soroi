import type { HostCommand } from "~/features/apps/host-protocol";
import type {
  PollRequest,
  PollResponse,
} from "~/features/databases/agent-protocol";
import { describe, expect, it, vi } from "vitest";
import { HOST_STATE_PATH } from "~/features/apps/engine/host-runtime";
import {
  pollRequestSchema,
  pollResponseSchema,
} from "~/features/databases/agent-protocol";
import { SETUP_STATE_PATH } from "~/features/databases/engines/postgres/cloud-init";

import type { DokkrClient } from "../dokkr-client";
import { createCommandQueue, pollOnce } from "../agent-loop";
import { createTestContext } from "../test-context";
import { imagesToRemove, parseDockerTime, pruneImages } from "./app-lifecycle";
import { hostLaneOf, isHostCommand } from "./host-commands";
import { createHostTestContext } from "./host-test-context";

const ID_A = "6f2b7a3e-1111-4222-8333-444455556666";
const ID_B = "7f2b7a3e-1111-4222-8333-444455556666";

function client(overrides: Partial<DokkrClient> = {}): DokkrClient {
  return {
    bootstrap: vi.fn(() =>
      Promise.resolve({ agentToken: "t".repeat(30), pollIntervalMs: 1000 }),
    ),
    poll: vi.fn(() =>
      Promise.resolve<PollResponse>({ commands: [], update: null }),
    ),
    result: vi.fn(() => Promise.resolve()),
    deploymentLog: vi.fn(() => Promise.resolve()),
    appLogs: vi.fn(() => Promise.resolve()),
    binary: vi.fn(() =>
      Promise.resolve({ bytes: new Uint8Array(), sha256: null }),
    ),
    sendMoveFile: vi.fn(() => Promise.resolve({ status: 200, sizeBytes: 0 })),
    fetchMoveFile: vi.fn(() => Promise.resolve({ status: 200, sizeBytes: 0 })),
    ...overrides,
  };
}

describe("host commands in the agent loop", () => {
  it("tells host and database commands apart", () => {
    expect(isHostCommand({ type: "deployApp" })).toBe(true);
    expect(isHostCommand({ type: "applyRoutes" })).toBe(true);
    expect(isHostCommand({ type: "restart" })).toBe(false);
    expect(hostLaneOf({ type: "deployApp" })).toBe("build");
    expect(hostLaneOf({ type: "pruneImages" })).toBe("build");
    expect(hostLaneOf({ type: "applyRoutes" })).toBe("control");
  });

  it("parses host commands from a poll answer and refuses unknown ones", () => {
    const parsed = pollResponseSchema.parse({
      commands: [{ id: ID_A, command: { type: "stopApp", appSlug: "web" } }],
      update: null,
    });
    expect(parsed.commands[0]?.command.type).toBe("stopApp");
    expect(
      pollResponseSchema.safeParse({
        commands: [{ id: ID_A, command: { type: "runShell", script: "id" } }],
        update: null,
      }).success,
    ).toBe(false);
  });

  it("runs one build at a time but never makes route changes wait for a build", async () => {
    const { ctx } = createTestContext();
    const order: string[] = [];
    let finishBuild = () => undefined as void;
    const execute = vi.fn((command: { type: string }) => {
      order.push(`start ${command.type}`);
      if (command.type === "deployApp" && order.length === 1) {
        return new Promise<{ kind: "none" }>((resolve) => {
          finishBuild = () => {
            order.push("end deployApp");
            resolve({ kind: "none" });
          };
        });
      }
      order.push(`end ${command.type}`);
      return Promise.resolve({ kind: "none" as const });
    });
    const queue = createCommandQueue(
      { ctx, client: client(), execute, laneOf: hostLaneOf },
      () => "token",
    );
    const deploy = { type: "deployApp" } as unknown as HostCommand;
    const drained = queue.enqueue([
      { id: ID_A, command: deploy },
      { id: ID_B, command: { type: "applyRoutes", routes: [] } },
      { id: "8f2b7a3e-1111-4222-8333-444455556666", command: deploy },
    ]);
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual([
      "start deployApp",
      "start applyRoutes",
      "end applyRoutes",
    ]);
    finishBuild();
    await drained;
    expect(order).toEqual([
      "start deployApp",
      "start applyRoutes",
      "end applyRoutes",
      "end deployApp",
      "start deployApp",
      "end deployApp",
    ]);
  });

  it("sends host metrics with the heartbeat once setup is done", async () => {
    const { ctx } = createTestContext({
      files: { [SETUP_STATE_PATH]: "done setup" },
    });
    const polls: PollRequest[] = [];
    const dokkr = client({
      poll: (_token, body) => {
        polls.push(body);
        return Promise.resolve({ commands: [], update: null });
      },
    });
    const hostMetrics = {
      cpuPercent: 3,
      memoryUsedBytes: 1,
      memoryTotalBytes: 2,
      diskUsedBytes: 3,
      diskTotalBytes: 4,
      apps: [],
    };
    const deps = {
      ctx,
      client: dokkr,
      tokenPath: "t",
      configPath: "c",
      binarySha256: null,
      collect: null,
      collectHost: () => Promise.resolve(hostMetrics),
      execute: () => Promise.resolve({ kind: "none" as const }),
      selfUpdate: () => Promise.resolve(),
      exit: () => undefined,
    };
    await pollOnce(deps, {
      token: "token",
      queue: createCommandQueue(deps, () => "token"),
    });
    expect(polls[0]?.hostMetrics).toEqual(hostMetrics);
    expect(polls[0]?.metrics).toBeNull();
    expect(pollRequestSchema.safeParse(polls[0]).success).toBe(true);
  });
});

describe("imagesToRemove", () => {
  const image = (repository: string, tag: string, day: number) => ({
    repository,
    image: `${repository}:${tag}`,
    created: Date.UTC(2026, 9, day),
  });

  it("keeps the live image and the newest earlier one of every app", () => {
    const images = [
      image("dokkr/web", "c", 29),
      image("dokkr/web", "a", 27),
      image("dokkr/web", "b", 28),
      image("dokkr/api", "x", 20),
    ];
    expect(imagesToRemove(images, new Set(["dokkr/web:c"]), 2)).toEqual([
      "dokkr/web:a",
    ]);
  });

  it("keeps the newer image after a rollback to an older one", () => {
    const images = [
      image("dokkr/web", "c", 29),
      image("dokkr/web", "b", 28),
      image("dokkr/web", "a", 27),
    ];
    expect(imagesToRemove(images, new Set(["dokkr/web:b"]), 2)).toEqual([
      "dokkr/web:a",
    ]);
  });

  it("never removes an image a container uses, even past the count", () => {
    const images = [
      image("dokkr/web", "c", 29),
      image("dokkr/web", "b", 28),
      image("dokkr/web", "a", 27),
    ];
    const used = new Set(["dokkr/web:a", "dokkr/web:b", "dokkr/web:c"]);
    expect(imagesToRemove(images, used, 2)).toEqual([]);
  });

  it("keeps the two newest images of an app without a container", () => {
    const images = [
      image("dokkr/web", "a", 27),
      image("dokkr/web", "c", 29),
      image("dokkr/web", "b", 28),
    ];
    expect(imagesToRemove(images, new Set(), 2)).toEqual(["dokkr/web:a"]);
  });
});

describe("pruneImages", () => {
  const listing = [
    "dokkr/web\tc\t2026-10-29 12:00:00 +0000 UTC",
    "dokkr/web\ta\t2026-10-27 12:00:00 +0000 UTC",
    "dokkr/web\tb\t2026-10-28 12:00:00 +0000 UTC",
    "dokkr/web\told\t2026-10-01 12:00:00 +0000 UTC",
    "dokkr/api\tx\t2026-10-20 12:00:00 +0000 UTC",
    "dokkr/web\t<none>\t2026-10-01 12:00:00 +0000 UTC",
  ].join("\n");

  it("removes old images one by one and caps the build cache", async () => {
    const host = createHostTestContext({
      respond: (call) => {
        if (call.args[0] === "image" && call.args[1] === "ls") {
          return { stdout: listing };
        }
        if (call.args[0] === "ps") return { stdout: "dokkr/web:old\n" };
        return undefined;
      },
    });
    const removed = await pruneImages(host.runtime, 2);
    expect(removed).toEqual(["dokkr/web:b", "dokkr/web:a"]);
    expect(host.lines()).toEqual([
      "docker image ls --filter reference=dokkr/* --format {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}",
      "docker ps --all --format {{.Image}}",
      "docker image rm dokkr/web:b",
      "docker image rm dokkr/web:a",
      "docker image prune --force",
      "docker buildx prune --builder dokkr-builder --all --force --filter until=72h",
      "docker buildx prune --builder dokkr-builder --all --force --max-used-space 2gb",
    ]);
    expect(parseDockerTime("2026-10-29 12:00:00 +0200 EET")).toBe(
      Date.parse("2026-10-29T10:00:00Z"),
    );
  });

  it("goes on after Docker refuses one image and keeps its start command", async () => {
    const host = createHostTestContext({
      files: {
        [HOST_STATE_PATH]: JSON.stringify({
          routes: [],
          apps: {},
          startCommands: { "dokkr/web:a": "a", "dokkr/web:b": "b" },
        }),
      },
      respond: (call) => {
        if (call.args[0] === "image" && call.args[1] === "ls") {
          return { stdout: listing };
        }
        if (call.args[0] === "ps") return { stdout: "dokkr/web:old\n" };
        if (call.args[1] === "rm" && call.args[2] === "dokkr/web:b") {
          return { code: 1, stderr: "image is being used" };
        }
        return undefined;
      },
    });
    const removed = await pruneImages(host.runtime, 2, { cache: "all" });
    expect(removed).toEqual(["dokkr/web:a"]);
    expect(host.lines().slice(-2)).toEqual([
      "docker image prune --force",
      "docker buildx prune --builder dokkr-builder --all --force",
    ]);
    const saved = JSON.parse(host.files.get(HOST_STATE_PATH) ?? "{}") as {
      startCommands: Record<string, string>;
    };
    expect(saved.startCommands).toEqual({ "dokkr/web:b": "b" });
  });
});
