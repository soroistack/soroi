import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  PLACEMENT_GROUP_OPERATIONS,
  planPlacementGroupInput,
} from "~/features/placement-groups/placement-groups";
import { listPlacementGroups } from "~/features/placement-groups/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const placementGroupsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listPlacementGroups(ctx.db, ctx.workspace.id),
  ),

  ...createPlanProcedures(planPlacementGroupInput, PLACEMENT_GROUP_OPERATIONS),
});
