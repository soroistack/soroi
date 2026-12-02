import { listAgentNames } from "~/features/mcp/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const mcpRouter = createTRPCRouter({
  // Old grant ID to client name, for plans and audit events from before Soroi MCP.
  agentNames: workspaceProcedure.query(({ ctx }) =>
    listAgentNames(ctx.db, ctx.workspace.id),
  ),
});
