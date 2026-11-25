import type { HostCommand } from "~/features/apps/host-protocol";
import type {
  PollRequest,
  PollResponse,
} from "~/features/databases/agent-protocol";
import { describe, expect, it, vi } from "vitest";
import {
  pollRequestSchema,
  pollResponseSchema,
} from "~/features/databases/agent-protocol";
import { SETUP_STATE_PATH } from "~/features/databases/engines/postgres/cloud-init";

import type { OrbitClient } from "../orbit-client";
import { createCommandQueue, pollOnce } from "../agent-loop";
import { createTestContext } from "../test-context";
import { parseDockerTime, pruneImages } from "./app-lifecycle";
import { hostLaneOf, isHostCommand } from "./host-commands";
import { createHostTestContext } from "./host-test-context";

const ID_A = "6f2b7a3e-1111-4222-8333-444455556666";
const ID_B = "7f2b7a3e-1111-4222-8333-444455556666";

function client(overrides: Partial<OrbitClient> = {}): OrbitClient {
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
    const orbit = client({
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
      client: orbit,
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

describe("pruneImages", () => {
  it("keeps the newest images per app and every image a container uses", async () => {
    const host = createHostTestContext({
      respond: (call) => {
        if (call.args[0] === "image" && call.args[1] === "ls") {
          return {
            stdout: [
              "orbit/web\tc\t2026-10-29 12:00:00 +0000 UTC",
              "orbit/web\ta\t2026-10-27 12:00:00 +0000 UTC",
              "orbit/web\tb\t2026-10-28 12:00:00 +0000 UTC",
              "orbit/web\told\t2026-10-01 12:00:00 +0000 UTC",
              "orbit/api\tx\t2026-10-20 12:00:00 +0000 UTC",
              "orbit/web\t<none>\t2026-10-01 12:00:00 +0000 UTC",
            ].join("\n"),
          };
        }
        if (call.args[0] === "ps") return { stdout: "orbit/web:old\n" };
        return undefined;
      },
    });
    const removed = await pruneImages(host.runtime, 2);
    expect(removed).toEqual(["orbit/web:a"]);
    expect(host.lines()).toEqual([
      "docker image ls --filter reference=orbit/* --format {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}",
      "docker ps --all --format {{.Image}}",
      "docker image rm orbit/web:a",
      "docker image prune --force",
      "docker buildx prune --builder orbit-builder-v3 --force --filter until=72h",
      "docker buildx prune --builder orbit-builder-v3 --force --max-used-space 3gb",
    ]);
    expect(parseDockerTime("2026-10-29 12:00:00 +0200 EET")).toBe(
      Date.parse("2026-10-29T10:00:00Z"),
    );
  });
});
