import type { Clock } from "~/providers/hetzner/clock";
import { abortReason } from "~/providers/hetzner/clock";

interface Timer {
  at: number;
  order: number;
  resolve: () => void;
}

export type ManualClock = Clock & {
  // Moves time forward and fires due timers in order. Promise callbacks run between timers.
  advance: (ms: number) => Promise<void>;
  // Advances in steps until the promise settles. Fails after maxMs of fake time.
  runUntil: <T>(
    promise: Promise<T>,
    options?: { stepMs?: number; maxMs?: number },
  ) => Promise<T>;
  pendingTimers: () => number;
};

// A deterministic clock for tests. Time moves only when advance() or runUntil() is called.
export function createManualClock(
  start = Date.UTC(2026, 9, 29, 12),
): ManualClock {
  let now = start;
  let order = 0;
  let timers: Timer[] = [];

  function flush() {
    return new Promise<void>((resolve) => setImmediate(resolve));
  }

  async function advance(ms: number) {
    const target = now + ms;
    await flush();
    for (;;) {
      const due = timers
        .filter((timer) => timer.at <= target)
        .sort((a, b) => a.at - b.at || a.order - b.order)[0];
      if (!due) break;
      timers = timers.filter((timer) => timer !== due);
      now = Math.max(now, due.at);
      due.resolve();
      await flush();
    }
    now = target;
    await flush();
  }

  return {
    now: () => now,
    sleep(ms, signal) {
      if (signal?.aborted) return Promise.reject(abortReason(signal));
      return new Promise<void>((resolve, reject) => {
        const timer: Timer = {
          at: now + Math.max(0, ms),
          order: order++,
          resolve: () => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
          },
        };
        function onAbort() {
          timers = timers.filter((entry) => entry !== timer);
          if (signal) reject(abortReason(signal));
        }
        signal?.addEventListener("abort", onAbort, { once: true });
        timers.push(timer);
      });
    },
    advance,
    async runUntil(promise, options = {}) {
      const stepMs = options.stepMs ?? 500;
      const maxMs = options.maxMs ?? 600_000;
      let settled = false;
      const tracked = promise.finally(() => {
        settled = true;
      });
      // Avoids an unhandled rejection while time moves. The caller still gets the rejection.
      tracked.catch(() => undefined);
      for (let elapsed = 0; !settled; elapsed += stepMs) {
        if (elapsed > maxMs) {
          throw new Error(
            `Promise did not settle within ${maxMs} ms of fake time`,
          );
        }
        await advance(stepMs);
      }
      return tracked;
    },
    pendingTimers: () => timers.length,
  };
}
