import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  listSnapshots,
  listSnapshotServers,
} from "~/features/snapshots/server/service";
import {
  planSnapshotInput,
  SNAPSHOT_OPERATIONS,
} from "~/features/snapshots/snapshots";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const snapshotsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listSnapshots(ctx.db, ctx.workspace.id),
  ),

  // Servers to take a snapshot of or to restore one to.
  servers: workspaceProcedure.query(({ ctx }) =>
    listSnapshotServers(ctx.db, ctx.workspace.id),
  ),

  ...createPlanProcedures(planSnapshotInput, SNAPSHOT_OPERATIONS),
});
