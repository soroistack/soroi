// The /api/health answer for uptime monitors. It shows only up/down facts, never versions, hosts or errors.

export interface HealthChecks {
  // Resolves when the database answers.
  pingDatabase: () => Promise<unknown>;
  // True when the agent binary that new servers download is built.
  agentBuilt: () => Promise<boolean>;
  timeoutMs?: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function checkHealth(checks: HealthChecks) {
  const timeoutMs = checks.timeoutMs ?? 2000;
  const database = await withTimeout(checks.pingDatabase(), timeoutMs).then(
    () => "ok" as const,
    () => "down" as const,
  );
  const agent = await withTimeout(checks.agentBuilt(), timeoutMs).then(
    (built) => (built ? ("ok" as const) : ("missing" as const)),
    () => "missing" as const,
  );
  // Only the database decides the status: without it Orbit cannot serve anything.
  const ok = database === "ok";
  return {
    status: ok ? 200 : 503,
    body: { status: ok ? "ok" : "down", database, agent },
  };
}
