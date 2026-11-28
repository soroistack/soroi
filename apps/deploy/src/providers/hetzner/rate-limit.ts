import type { Clock } from "~/providers/hetzner/clock";
import { abortReason, systemClock } from "~/providers/hetzner/clock";

export type Priority = "interactive" | "background";

export interface RateLimiter {
  // Waits for a request slot. Interactive waiters always go before background waiters.
  acquire: (priority: Priority, signal?: AbortSignal) => Promise<void>;
  // Reads RateLimit-Limit, RateLimit-Remaining and RateLimit-Reset from a response.
  sync: (headers: Headers) => void;
  // Blocks the bucket after a 429 until the next request slot, plus jitter.
  pauseAfterRateLimit: (headers: Headers) => void;
  snapshot: () => {
    limit: number;
    tokens: number;
    blockedUntil: number;
    waiting: Record<Priority, number>;
  };
}

interface Waiter {
  grant: () => void;
}

const HOUR_MS = 3_600_000;

// One limiter per Hetzner project. Hetzner refills 1 request per second up to 3600 per hour.
export function createRateLimiter(
  options: {
    limit?: number;
    clock?: Clock;
    random?: () => number;
    jitterMs?: number;
  } = {},
): RateLimiter {
  const clock = options.clock ?? systemClock;
  const random = options.random ?? Math.random;
  const jitterMs = options.jitterMs ?? 1000;
  let limit = options.limit ?? 3600;
  let tokens = limit;
  let lastRefill = clock.now();
  let blockedUntil = 0;
  let timerPending = false;
  const queues: Record<Priority, Waiter[]> = {
    interactive: [],
    background: [],
  };

  function refillPerMs() {
    return limit / HOUR_MS;
  }

  function refill() {
    const now = clock.now();
    tokens = Math.min(limit, tokens + (now - lastRefill) * refillPerMs());
    lastRefill = now;
  }

  function nextWaiter() {
    return queues.interactive.shift() ?? queues.background.shift();
  }

  function waitingCount() {
    return queues.interactive.length + queues.background.length;
  }

  function pump() {
    refill();
    const now = clock.now();
    while (waitingCount() > 0 && tokens >= 1 && now >= blockedUntil) {
      const waiter = nextWaiter();
      if (!waiter) break;
      tokens -= 1;
      waiter.grant();
    }
    if (waitingCount() === 0 || timerPending) return;
    const waitMs = Math.max(
      blockedUntil - now,
      Math.ceil((1 - tokens) / refillPerMs()),
      1,
    );
    timerPending = true;
    void clock.sleep(waitMs).then(() => {
      timerPending = false;
      pump();
    });
  }

  function sync(headers: Headers) {
    const headerLimit = readNumber(headers, "RateLimit-Limit");
    const remaining = readNumber(headers, "RateLimit-Remaining");
    refill();
    if (headerLimit !== null && headerLimit > 0) limit = headerLimit;
    // Other processes may share the project budget. Never trust a higher local count.
    if (remaining !== null) tokens = Math.min(tokens, remaining, limit);
  }

  return {
    acquire(priority, signal) {
      if (signal?.aborted) return Promise.reject(abortReason(signal));
      return new Promise<void>((resolve, reject) => {
        const queue = queues[priority];
        const waiter: Waiter = {
          grant() {
            signal?.removeEventListener("abort", onAbort);
            resolve();
          },
        };
        function onAbort() {
          const index = queue.indexOf(waiter);
          if (index >= 0) queue.splice(index, 1);
          if (signal) reject(abortReason(signal));
        }
        signal?.addEventListener("abort", onAbort, { once: true });
        queue.push(waiter);
        pump();
      });
    },

    sync,

    pauseAfterRateLimit(headers) {
      sync(headers);
      tokens = 0;
      const now = clock.now();
      const resetAt = readNumber(headers, "RateLimit-Reset");
      const nextSlot = now + Math.ceil(1 / refillPerMs());
      // RateLimit-Reset is when the bucket is full again. One slot frees long before that.
      const retryAt =
        resetAt === null ? nextSlot : Math.min(resetAt * 1000, nextSlot);
      blockedUntil = Math.max(retryAt, now) + Math.floor(random() * jitterMs);
      lastRefill = now;
    },

    snapshot() {
      refill();
      return {
        limit,
        tokens,
        blockedUntil,
        waiting: {
          interactive: queues.interactive.length,
          background: queues.background.length,
        },
      };
    },
  };
}

function readNumber(headers: Headers, name: string) {
  const value = headers.get(name);
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
