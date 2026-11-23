// waitFor calls fn until it returns a value that is not undefined, null or false. It fails after the timeout
// with the last error or value, so a failed test shows what it saw.
export async function waitFor<T>(fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, opts: { timeout?: number; interval?: number; what?: string } = {}): Promise<T> {
  const deadline = Date.now() + (opts.timeout ?? 10_000);
  let last: unknown;
  for (;;) {
    try {
      const v = await fn();
      if (v !== undefined && v !== null && v !== false) return v as T;
      last = v;
    } catch (err) {
      last = err;
    }
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${opts.what ?? "a condition"}: ${last instanceof Error ? last.message : JSON.stringify(last)}`);
    }
    await sleep(opts.interval ?? 100);
  }
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
