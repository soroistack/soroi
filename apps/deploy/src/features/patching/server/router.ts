import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { PATCH_OPERATIONS, planPatchInput } from "~/features/patching/patching";
import {
  getCardFixes,
  getPatchOverview,
} from "~/features/patching/server/service";
import { listPatchCards } from "~/features/vulnerabilities/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const patchingRouter = createTRPCRouter({
  // Patches applied by themselves this week and the ones waiting for a confirm. Home and the
  // vulnerabilities page show it.
  overview: workspaceProcedure.query(({ ctx }) =>
    getPatchOverview(ctx.db, ctx.workspace.id, new Date()),
  ),
  // The fix status of every card on the vulnerabilities page for this workspace's servers and apps.
  // The cards themselves are the same for everyone (vulnerabilities.page).
  cardFixes: workspaceProcedure.query(async ({ ctx }) => {
    const now = new Date();
    return getCardFixes(
      ctx.db,
      ctx.workspace.id,
      await listPatchCards(ctx.db, now),
      now,
    );
  }),
  ...createPlanProcedures(planPatchInput, PATCH_OPERATIONS),
});
