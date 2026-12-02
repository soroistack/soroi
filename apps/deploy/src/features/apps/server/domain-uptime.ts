import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { App, AppDomain } from "~/features/apps/server/schema";

export type UptimeFetch = (url: string, init: RequestInit) => Promise<Response>;

type Probe = { up: true } | { up: false; reason: string };

const TIMEOUT_MS = 10_000;
const BATCH = 8;
const CHECKED: ("active" | "error")[] = ["active", "error"];

function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "";
  if (error.name === "TimeoutError" || error.name === "AbortError") {
    return "TIMEOUT";
  }
  const cause: unknown = error.cause;
  if (cause && typeof cause === "object" && "code" in cause) {
    return String(cause.code);
  }
  return "";
}

function reasonOf(code: string) {
  if (code === "TIMEOUT") return `No answer within ${TIMEOUT_MS / 1000} s.`;
  if (code === "ENOTFOUND") return "The domain does not resolve.";
  if (code === "ECONNREFUSED") return "The server refused the connection.";
  if (/CERT|SSL|TLS/.test(code)) {
    return "HTTPS does not work: the server has no valid certificate for this domain yet.";
  }
  return code ? `Cannot connect (${code}).` : "Cannot connect.";
}

// A 404 or a login redirect still means the app runs. Only 5xx and no answer count as down.
async function probeOnce(fetcher: UptimeFetch, url: string): Promise<Probe> {
  try {
    const response = await fetcher(url, {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": "Soroi Deploy uptime check" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.status < 500
      ? { up: true }
      : { up: false, reason: `The app answers with HTTP ${response.status}.` };
  } catch (error) {
    return { up: false, reason: reasonOf(errorCode(error)) };
  }
}

// A second try keeps one lost packet from showing the app as offline.
export async function probeDomain(fetcher: UptimeFetch, url: string) {
  const first = await probeOnce(fetcher, url);
  return first.up ? first : probeOnce(fetcher, url);
}

// Domains still waiting for DNS are left to checkPendingDomains.
export async function checkDomainUptime(
  db: DbOrTx,
  input: { fetch: UptimeFetch; now: Date },
) {
  const rows = await db
    .select({
      id: AppDomain.id,
      domain: AppDomain.domain,
      healthCheckPath: App.healthCheckPath,
    })
    .from(AppDomain)
    .innerJoin(App, eq(App.id, AppDomain.appId))
    .where(
      and(
        eq(App.status, "live"),
        isNull(App.deletedAt),
        inArray(AppDomain.status, CHECKED),
      ),
    );
  let down = 0;
  for (let start = 0; start < rows.length; start += BATCH) {
    const batch = rows.slice(start, start + BATCH);
    const probes = await Promise.all(
      batch.map((row) =>
        probeDomain(input.fetch, `https://${row.domain}${row.healthCheckPath}`),
      ),
    );
    for (const [index, row] of batch.entries()) {
      const probe = probes[index];
      if (!probe) continue;
      if (!probe.up) down += 1;
      await db
        .update(AppDomain)
        .set(
          probe.up
            ? { status: "active", statusMessage: null, checkedAt: input.now }
            : {
                status: "error",
                statusMessage: probe.reason,
                checkedAt: input.now,
              },
        )
        .where(
          and(eq(AppDomain.id, row.id), inArray(AppDomain.status, CHECKED)),
        );
    }
  }
  return { checked: rows.length, down };
}
