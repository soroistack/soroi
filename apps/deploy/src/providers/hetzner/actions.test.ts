import type { Action } from "~/providers/hetzner/actions";
import { describe, expect, it } from "vitest";
import {
  ACTION_BATCH_SIZE,
  getActions,
  waitForAction,
} from "~/providers/hetzner/actions";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import { createServer } from "~/providers/hetzner/resources/servers";
import { createSshKey } from "~/providers/hetzner/resources/ssh-keys";

describe("actions", () => {
  it("reads many actions with batched GET /actions?id= requests", async () => {
    const urls: string[] = [];
    const fetchStub: typeof fetch = (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      urls.push(url.pathname + url.search);
      const actions = url.searchParams.getAll("id").map((id) => ({
        id: Number(id),
        command: "start_server",
        status: "success",
        started: "2026-10-29T12:00:00Z",
        finished: "2026-10-29T12:00:05Z",
        progress: 100,
        resources: [{ id: 1, type: "server" }],
        error: null,
      }));
      return Promise.resolve(new Response(JSON.stringify({ actions })));
    };
    const client = createHetznerClient({
      token: "test-token",
      fetch: fetchStub,
    });
    const ids = Array.from({ length: 30 }, (_, index) => index + 1);

    const actions = await getActions(client, [...ids, 1, 2]);

    expect(actions.map((action) => action.id)).toEqual(ids);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/^\/v1\/actions\?id=1&id=2&id=3/);
    expect(
      new URL(`http://x${urls[0]}`).searchParams.getAll("id"),
    ).toHaveLength(ACTION_BATCH_SIZE);
    expect(urls.every((url) => !url.includes("/servers/"))).toBe(true);
    expect(actions[0]).toMatchObject({
      status: "success",
      startedAt: "2026-10-29T12:00:00Z",
      finishedAt: "2026-10-29T12:00:05Z",
    });
  });

  it("waits for an action with backoff and reports progress", async () => {
    const clock = createManualClock();
    const fake = createFakeHetzner({
      clock,
      actionDurationMs: 20_000,
      seed: false,
    });
    const client = createHetznerClient({
      token: "test-token",
      fetch: fake.fetch,
    });
    await createSshKey(client, {
      name: "ops",
      publicKey: "ssh-ed25519 AAAA ops",
    });
    const created = await createServer(client, {
      name: "web-1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
      sshKeys: ["ops"],
    });
    fake.requests.length = 0;

    const progress: Action[] = [];
    const finished = await clock.runUntil(
      waitForAction(client, created.action.id, {
        clock,
        onProgress: (action) => progress.push(action),
      }),
      { stepMs: 250 },
    );

    expect(finished.status).toBe("success");
    expect(progress.map((action) => action.status)).toContain("running");
    const percents = progress.map((action) => action.progress);
    expect(percents).toEqual([...percents].sort((a, b) => a - b));
    // Polls at 0, 1, 3, 7, 15 and 25 seconds: backoff doubles and caps at 10 s.
    expect(fake.requests).toHaveLength(6);
    expect(fake.requests.every((request) => request.path === "/actions")).toBe(
      true,
    );
  });

  it("stops waiting when the signal aborts", async () => {
    const clock = createManualClock();
    const fake = createFakeHetzner({
      clock,
      actionDurationMs: 60_000,
      seed: false,
    });
    const client = createHetznerClient({
      token: "test-token",
      fetch: fake.fetch,
    });
    const created = await createServer(client, {
      name: "web-2",
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
    });
    const controller = new AbortController();
    const waiting = waitForAction(client, created.action.id, {
      clock,
      signal: controller.signal,
    });
    await clock.advance(1500);
    controller.abort(new Error("cancelled"));
    await expect(waiting).rejects.toThrow("cancelled");
  });
});
