import type { PollResponse } from "~/features/databases/agent-protocol";
import { describe, expect, it, vi } from "vitest";
import { SETUP_STATE_PATH } from "~/features/databases/engines/postgres/cloud-init";

import type { DokkrClient } from "./dokkr-client";
import {
  createCommandQueue,
  ensureToken,
  parseSetupState,
  pollOnce,
} from "./agent-loop";
import { selfUpdate, sha256Hex } from "./self-update";
import { createTestContext } from "./test-context";

const COMMAND_ID = "6f2b7a3e-1111-4222-8333-444455556666";

function fakeClient(overrides: Partial<DokkrClient> = {}) {
  const client: DokkrClient = {
    bootstrap: vi.fn(() =>
      Promise.resolve({
        agentToken: "oat_long-lived-token-0123456789",
        pollIntervalMs: 1000,
      }),
    ),
    poll: vi.fn(() =>
      Promise.resolve<PollResponse>({ commands: [], update: null }),
    ),
    result: vi.fn(() => Promise.resolve()),
    deploymentLog: vi.fn(() => Promise.resolve()),
    appLogs: vi.fn(() => Promise.resolve()),
    binary: vi.fn(() =>
      Promise.resolve({ bytes: new Uint8Array([1, 2, 3]), sha256: null }),
    ),
    sendMoveFile: vi.fn(() => Promise.resolve({ status: 200, sizeBytes: 0 })),
    fetchMoveFile: vi.fn(() => Promise.resolve({ status: 200, sizeBytes: 0 })),
    ...overrides,
  };
  return client;
}

describe("bootstrap", () => {
  it("swaps the bootstrap token once, stores the token 0600 and drops the bootstrap token", async () => {
    const { ctx, files, modes } = createTestContext();
    const client = fakeClient();
    const deps = {
      ctx,
      client,
      tokenPath: "/var/lib/dokkr-agent/token",
      configPath: "/etc/dokkr/agent.json",
    };
    expect(await ensureToken(deps)).toBe("oat_long-lived-token-0123456789");
    expect(modes.get("/var/lib/dokkr-agent/token")).toBe(0o600);
    expect(
      JSON.parse(files.get("/etc/dokkr/agent.json") ?? "{}"),
    ).toMatchObject({ bootstrapToken: null });
    // The second start reads the stored token and never calls bootstrap again.
    expect(await ensureToken(deps)).toBe("oat_long-lived-token-0123456789");
    expect(client.bootstrap).toHaveBeenCalledTimes(1);
  });
});

describe("polling", () => {
  it("reports setup progress and sends no metrics until setup is done", async () => {
    expect(parseSetupState(null)).toEqual({ state: "running", step: "boot" });
    expect(parseSetupState("failed packages 2026")).toEqual({
      state: "failed",
      step: "packages",
    });
    expect(parseSetupState("done setup 2026")).toEqual({
      state: "done",
      step: "done",
    });

    const { ctx } = createTestContext({
      files: { [SETUP_STATE_PATH]: "running packages" },
    });
    const client = fakeClient();
    const collect = vi.fn(() => Promise.reject(new Error("must not run")));
    const deps = {
      ctx,
      client,
      tokenPath: "t",
      configPath: "c",
      binarySha256: null,
      collect,
      execute: vi.fn(),
      selfUpdate: vi.fn(),
      exit: vi.fn(),
    };
    await pollOnce(deps, {
      token: "tok",
      queue: createCommandQueue(deps, () => "tok"),
    });
    expect(collect).not.toHaveBeenCalled();
    expect(client.poll).toHaveBeenCalledWith(
      "tok",
      expect.objectContaining({
        metrics: null,
        setup: { state: "running", step: "packages" },
      }),
    );
  });

  it("runs commands in the background and reports results without secrets", async () => {
    const { ctx } = createTestContext({
      files: { [SETUP_STATE_PATH]: "done setup" },
    });
    const client = fakeClient({
      poll: vi.fn(() =>
        Promise.resolve<PollResponse>({
          commands: [
            {
              id: COMMAND_ID,
              command: {
                type: "rotatePassword",
                role: "app_admin",
                password: "secret-password-0123456789",
              },
            },
          ],
          update: null,
        }),
      ),
    });
    const execute = vi.fn(() =>
      Promise.reject(new Error("psql failed near secret-password-0123456789")),
    );
    const deps = {
      ctx,
      client,
      tokenPath: "t",
      configPath: "c",
      binarySha256: null,
      collect: null,
      execute,
      selfUpdate: vi.fn(),
      exit: vi.fn(),
    };
    const queue = createCommandQueue(deps, () => "tok");
    const polled = await pollOnce(deps, { token: "tok", queue });
    await polled?.drained;
    expect(execute).toHaveBeenCalledTimes(1);
    expect(client.result).toHaveBeenCalledWith("tok", {
      commandId: COMMAND_ID,
      ok: false,
      error: "psql failed near [redacted]",
      output: { kind: "none" },
    });
    expect(queue.running()).toEqual([]);
  });

  it("updates itself only when idle, then exits", async () => {
    const { ctx } = createTestContext({
      files: { [SETUP_STATE_PATH]: "done setup" },
    });
    const client = fakeClient({
      poll: vi.fn(() =>
        Promise.resolve<PollResponse>({
          commands: [],
          update: { sha256: "b".repeat(64), path: "/api/agent/binary" },
        }),
      ),
    });
    const deps = {
      ctx,
      client,
      tokenPath: "t",
      configPath: "c",
      binarySha256: "a".repeat(64),
      collect: null,
      execute: vi.fn(),
      selfUpdate: vi.fn(() => Promise.resolve()),
      exit: vi.fn(),
    };
    expect(
      await pollOnce(deps, {
        token: "tok",
        queue: createCommandQueue(deps, () => "tok"),
      }),
    ).toBeNull();
    expect(deps.selfUpdate).toHaveBeenCalledTimes(1);
    expect(deps.exit).toHaveBeenCalledTimes(1);
  });
});

describe("selfUpdate", () => {
  it("installs a binary only when its sha256 matches", async () => {
    const bytes = new Uint8Array([7, 7, 7]);
    const client = { binary: () => Promise.resolve({ bytes, sha256: null }) };
    const install = vi.fn(() => Promise.resolve());
    await expect(
      selfUpdate(
        client,
        { sha256: "0".repeat(64), path: "/api/agent/binary" },
        install,
      ),
    ).rejects.toThrow(/expected/);
    expect(install).not.toHaveBeenCalled();
    await selfUpdate(
      client,
      { sha256: sha256Hex(bytes), path: "/api/agent/binary" },
      install,
    );
    expect(install).toHaveBeenCalledWith(bytes);
  });
});
