// Runners that wait in a long poll sleep here until a job becomes pending.

const sleepers = new Set<() => void>();
let generation = 0;

// Wakes every waiting runner. The generation lets a runner notice a wake-up that came while it was
// looking for a job, so it never sleeps through one.
export function notifyRunners() {
  generation++;
  for (const wake of [...sleepers]) wake();
}

export function currentGeneration() {
  return generation;
}

// Resolves on notifyRunners, after ms, or when the request is aborted, whichever comes first.
export function sleepUntilWoken(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      sleepers.delete(done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    sleepers.add(done);
    signal.addEventListener("abort", done, { once: true });
  });
}
