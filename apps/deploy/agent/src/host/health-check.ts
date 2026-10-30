import type { HostContext } from "./host-context";

export const HEALTH_ATTEMPTS = 30;
export const HEALTH_INTERVAL_MS = 2_000;

// Healthy means any answer below 400. Redirects count: many apps send / to a login page.
export async function waitHealthy(
  ctx: Pick<HostContext, "httpStatus" | "sleep">,
  input: {
    url: string;
    attempts?: number;
    onAttempt?: (status: number | null, attempt: number) => void;
  },
) {
  const attempts = input.attempts ?? HEALTH_ATTEMPTS;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const status = await ctx.httpStatus(input.url, 5_000);
    if (status !== null && status < 400) return true;
    input.onAttempt?.(status, attempt);
    if (attempt < attempts) await ctx.sleep(HEALTH_INTERVAL_MS);
  }
  return false;
}
