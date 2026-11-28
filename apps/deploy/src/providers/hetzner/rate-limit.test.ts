import { describe, expect, it } from "vitest";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import { createRateLimiter } from "~/providers/hetzner/rate-limit";

function rateHeaders(limit: number, remaining: number, reset: number) {
  return new Headers({
    "RateLimit-Limit": String(limit),
    "RateLimit-Remaining": String(remaining),
    "RateLimit-Reset": String(reset),
  });
}

describe("rate limiter", () => {
  it("allows a burst up to the limit, then refills one request per second", async () => {
    const clock = createManualClock();
    const limiter = createRateLimiter({ clock, limit: 3600 });
    for (let index = 0; index < 3600; index += 1) {
      await limiter.acquire("interactive");
    }
    let granted = false;
    const next = limiter.acquire("interactive").then(() => {
      granted = true;
    });
    await clock.advance(999);
    expect(granted).toBe(false);
    await clock.advance(1);
    await next;
    expect(granted).toBe(true);
  });

  it("syncs limit and remaining from response headers", () => {
    const clock = createManualClock();
    const limiter = createRateLimiter({ clock });
    const resetSeconds = Math.ceil(clock.now() / 1000) + 3590;
    limiter.sync(rateHeaders(3600, 10, resetSeconds));
    expect(limiter.snapshot()).toMatchObject({ limit: 3600, tokens: 10 });

    // A higher remaining count from the server never raises the local count.
    limiter.sync(rateHeaders(3600, 500, resetSeconds));
    expect(limiter.snapshot().tokens).toBe(10);
  });

  it("serves interactive requests before background requests", async () => {
    const clock = createManualClock();
    const limiter = createRateLimiter({ clock });
    limiter.sync(rateHeaders(3600, 0, Math.ceil(clock.now() / 1000) + 3600));

    const order: string[] = [];
    const waits = [
      limiter.acquire("background").then(() => order.push("background-1")),
      limiter.acquire("background").then(() => order.push("background-2")),
      limiter.acquire("interactive").then(() => order.push("interactive-1")),
    ];
    expect(limiter.snapshot().waiting).toEqual({
      interactive: 1,
      background: 2,
    });

    await clock.advance(3000);
    await Promise.all(waits);
    expect(order).toEqual(["interactive-1", "background-1", "background-2"]);
  });

  it("rejects a waiting request when its signal aborts", async () => {
    const clock = createManualClock();
    const limiter = createRateLimiter({ clock });
    limiter.sync(rateHeaders(3600, 0, Math.ceil(clock.now() / 1000) + 3600));
    const controller = new AbortController();
    const waiting = limiter.acquire("background", controller.signal);
    controller.abort(new Error("stop"));
    await expect(waiting).rejects.toThrow("stop");
    expect(limiter.snapshot().waiting.background).toBe(0);
  });

  it("waits for the next slot plus jitter after HTTP 429, then retries", async () => {
    const clock = createManualClock();
    const limiter = createRateLimiter({
      clock,
      random: () => 0.5,
      jitterMs: 1000,
    });
    const calls: number[] = [];
    const fetchStub: typeof fetch = () => {
      calls.push(clock.now());
      const reset = Math.ceil(clock.now() / 1000) + 3600;
      if (calls.length === 1) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: "rate_limit_exceeded", message: "limit reached" },
            }),
            { status: 429, headers: rateHeaders(3600, 0, reset) },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ pricing: null }), {
          status: 200,
          headers: rateHeaders(3600, 0, reset),
        }),
      );
    };
    const client = createHetznerClient({
      token: "test-token",
      rateLimiter: limiter,
      fetch: fetchStub,
    });

    const result = client.get("/pricing");
    await clock.runUntil(result, { stepMs: 100 });
    expect(calls).toHaveLength(2);
    const [first = 0, second = 0] = calls;
    // One slot (1000 ms) plus half of the 1000 ms jitter.
    expect(second - first).toBe(1500);
  });

  it("gives up after the retry budget and throws rate_limit_exceeded", async () => {
    const clock = createManualClock();
    let calls = 0;
    const fetchStub: typeof fetch = () => {
      calls += 1;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            error: { code: "rate_limit_exceeded", message: "limit reached" },
          }),
          { status: 429 },
        ),
      );
    };
    const client = createHetznerClient({
      token: "test-token",
      rateLimiter: createRateLimiter({ clock, random: () => 0 }),
      fetch: fetchStub,
      maxRateLimitRetries: 2,
    });
    const result = client.get("/pricing");
    await expect(clock.runUntil(result, { stepMs: 250 })).rejects.toMatchObject(
      {
        cause: { kind: "api", code: "rate_limit_exceeded", status: 429 },
      },
    );
    expect(calls).toBe(3);
  });
});
