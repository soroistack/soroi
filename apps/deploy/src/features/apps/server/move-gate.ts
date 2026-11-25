import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { OPEN_MOVE_STATUSES } from "~/features/apps/app-move";
import { AppMove } from "~/features/apps/server/schema";

// Phases in which the app's data is on its way: nothing may deploy until the new server runs it.
const HOLDING_PHASES = [
  "prepare_target",
  "stop_source",
  "export",
  "import",
  "rollback",
] as const;

export async function openMoveOf(db: DbOrTx, appId: string) {
  const [row] = await db
    .select({
      id: AppMove.id,
      status: AppMove.status,
      phase: AppMove.phase,
      targetServerResourceId: AppMove.targetServerResourceId,
    })
    .from(AppMove)
    .where(
      and(
        eq(AppMove.appId, appId),
        inArray(AppMove.status, [...OPEN_MOVE_STATUSES]),
      ),
    )
    .orderBy(desc(AppMove.createdAt))
    .limit(1);
  return row ?? null;
}

// Queued deploys of a moving app wait. The deploy watchdog starts them once the move is over.
export async function moveHoldsDeploys(db: DbOrTx, appId: string) {
  const move = await openMoveOf(db, appId);
  if (!move) return false;
  return (
    move.status === "rolling_back" ||
    (HOLDING_PHASES as readonly string[]).includes(move.phase)
  );
}

// App changes wait while the app moves: they would act on the wrong server.
export async function assertAppNotMoving(
  db: DbOrTx,
  app: { id: string; name: string },
) {
  const move = await openMoveOf(db, app.id);
  if (!move) return;
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message:
      move.status === "failed"
        ? `App "${app.name}" has a move that did not finish. Retry it with move_app first.`
        : `App "${app.name}" is moving to another server. Try again when the move is done.`,
  });
}
