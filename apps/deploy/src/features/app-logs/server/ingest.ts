import type { LogLevel } from "~/features/app-logs/app-logs";
import type { AppLogRequest } from "~/features/apps/host-protocol";
import type { AppServerRow } from "~/features/apps/server/host-agent";
import type { DbOrTx } from "~/platform/db";
import { detectLevel } from "~/features/app-logs/log-level";
import { AppLogBatch, AppLogLine } from "~/features/app-logs/server/schema";
import { appLogRequestSchema } from "~/features/apps/host-protocol";
import {
  deploymentsByIds,
  liveAppsOnServer,
} from "~/features/apps/server/service";

export type AppLogIngestResult =
  | { ok: true; stored: number }
  | { ok: false; status: 400; error: string };

type Line = AppLogRequest["batches"][number]["lines"][number];

// A stack frame or a wrapped line under an error stays an error, so "errors only" shows the whole trace.
export function levelsOf(lines: readonly Line[]): (LogLevel | null)[] {
  const levels: (LogLevel | null)[] = [];
  const previous: Partial<Record<Line["stream"], LogLevel | null>> = {};
  for (const line of lines) {
    let level: LogLevel | null =
      line.stream === "dokkr" ? (line.level ?? "info") : detectLevel(line.text);
    if (
      level === null &&
      /^\s/.test(line.text) &&
      previous[line.stream] === "error"
    ) {
      level = "error";
    }
    previous[line.stream] = level;
    levels.push(level);
  }
  return levels;
}

// POST /api/agent/app-logs. Only apps on the calling server take lines. Batches for an app
// Dokkr does not know (deleted, or a container started by hand) are dropped.
export async function ingestAppLogs(
  db: DbOrTx,
  input: { server: AppServerRow; body: unknown },
): Promise<AppLogIngestResult> {
  const parsed = appLogRequestSchema.safeParse(input.body);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Malformed app logs." };
  }
  const { batches } = parsed.data;
  const apps = await liveAppsOnServer(db, input.server.id, [
    ...new Set(batches.map((batch) => batch.appSlug)),
  ]);
  const appBySlug = new Map(apps.map((app) => [app.slug, app.id]));
  // A label names a deployment of this app, or the line keeps no deployment.
  const deployments = await deploymentsByIds(db, [
    ...new Set(batches.flatMap((batch) => batch.deploymentId ?? [])),
  ]);
  const appOfDeployment = new Map(
    deployments.map((deployment) => [deployment.id, deployment.appId]),
  );

  let stored = 0;
  for (const batch of batches) {
    const appId = appBySlug.get(batch.appSlug);
    if (!appId) continue;
    const deploymentId =
      batch.deploymentId && appOfDeployment.get(batch.deploymentId) === appId
        ? batch.deploymentId
        : null;
    const levels = levelsOf(batch.lines);
    stored += await db.transaction(async (tx) => {
      const fresh = await tx
        .insert(AppLogBatch)
        .values({ id: batch.batchId, appId })
        .onConflictDoNothing()
        .returning({ id: AppLogBatch.id });
      if (fresh.length === 0) return 0;
      await tx.insert(AppLogLine).values(
        batch.lines.map((line, index) => ({
          appId,
          deploymentId,
          at: new Date(line.at),
          stream: line.stream,
          level: levels[index] ?? null,
          // Postgres text cannot hold NUL bytes.
          text: line.text.replaceAll("\u0000", ""),
        })),
      );
      return batch.lines.length;
    });
  }
  return { ok: true, stored };
}
