import { conversationIdInput } from "~/features/assistant/assistant";
import { toChatItems } from "~/features/assistant/server/history";
import { getAssistantModel } from "~/features/assistant/server/model-config";
import {
  deleteConversation,
  getConversation,
  listConversations,
  loadMessages,
  millicentsToCents,
  monthSpentMillicents,
} from "~/features/assistant/server/service";
import { buildAssistantTools } from "~/features/assistant/server/tools";
import { defaultOperationsDeps } from "~/features/operations/server/service";
import { env } from "~/platform/env";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

let toolTitles: Map<string, string> | null = null;

function titles() {
  toolTitles ??= new Map(
    buildAssistantTools(defaultOperationsDeps.registry).map((tool) => [
      tool.name,
      tool.title,
    ]),
  );
  return toolTitles;
}

export const assistantRouter = createTRPCRouter({
  // Whether the assistant can answer, and the workspace's budget use this month.
  status: workspaceProcedure.query(async ({ ctx }) => {
    const spent = await monthSpentMillicents(
      ctx.db,
      ctx.workspace.id,
      new Date(),
    );
    return {
      configured: getAssistantModel() !== null,
      spentCents: millicentsToCents(spent),
      budgetCents: env.ASSISTANT_MONTHLY_BUDGET_CENTS,
    };
  }),

  conversations: workspaceProcedure.query(({ ctx }) =>
    listConversations(ctx.db, {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
    }),
  ),

  conversation: workspaceProcedure
    .input(conversationIdInput)
    .query(async ({ ctx, input }) => {
      const conversation = await getConversation(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        conversationId: input.conversationId,
      });
      if (!conversation)
        throw trpcError("NOT_FOUND", "Conversation not found.");
      const rows = await loadMessages(ctx.db, conversation.id);
      return {
        id: conversation.id,
        title: conversation.title,
        items: toChatItems(rows, titles()),
      };
    }),

  delete: workspaceProcedure
    .input(conversationIdInput)
    .mutation(async ({ ctx, input }) => {
      const deleted = await deleteConversation(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        conversationId: input.conversationId,
      });
      if (!deleted) throw trpcError("NOT_FOUND", "Conversation not found.");
      return { ok: true };
    }),
});
