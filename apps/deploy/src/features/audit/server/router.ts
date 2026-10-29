import { auditListInput } from "~/features/audit/audit";
import { listAuditEvents } from "~/features/audit/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const auditRouter = createTRPCRouter({
  list: workspaceProcedure
    .input(auditListInput)
    .query(({ ctx, input }) =>
      listAuditEvents(ctx.db, ctx.workspace.id, input),
    ),
});
