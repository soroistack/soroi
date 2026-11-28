import type { ToolResultView } from "~/features/assistant/assistant";
import type { TokenUsage } from "~/features/assistant/server/model-prices";
import type { PlanStatus } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { and, count, desc, eq, gte, max, sum } from "drizzle-orm";
import { usageCostMillicents } from "~/features/assistant/server/model-prices";
import {
  AssistantConversation,
  AssistantMessage,
  AssistantUsage,
} from "~/features/assistant/server/schema";

export type ConversationRow = typeof AssistantConversation.$inferSelect;
export type MessageRow = typeof AssistantMessage.$inferSelect;

interface Owner {
  workspaceId: string;
  userId: string;
}

export async function createConversation(
  db: DbOrTx,
  args: Owner & { title: string },
) {
  const [row] = await db.insert(AssistantConversation).values(args).returning();
  if (!row) throw new Error("Conversation insert returned no row.");
  return row;
}

// Only the owner sees a conversation, and only in its workspace.
export async function getConversation(
  db: DbOrTx,
  args: Owner & { conversationId: string },
) {
  const [row] = await db
    .select()
    .from(AssistantConversation)
    .where(
      and(
        eq(AssistantConversation.id, args.conversationId),
        eq(AssistantConversation.workspaceId, args.workspaceId),
        eq(AssistantConversation.userId, args.userId),
      ),
    );
  return row ?? null;
}

export function listConversations(db: DbOrTx, args: Owner) {
  return db
    .select({
      id: AssistantConversation.id,
      title: AssistantConversation.title,
      updatedAt: AssistantConversation.updatedAt,
    })
    .from(AssistantConversation)
    .where(
      and(
        eq(AssistantConversation.workspaceId, args.workspaceId),
        eq(AssistantConversation.userId, args.userId),
      ),
    )
    .orderBy(desc(AssistantConversation.updatedAt))
    .limit(50);
}

export async function deleteConversation(
  db: DbOrTx,
  args: Owner & { conversationId: string },
) {
  const deleted = await db
    .delete(AssistantConversation)
    .where(
      and(
        eq(AssistantConversation.id, args.conversationId),
        eq(AssistantConversation.workspaceId, args.workspaceId),
        eq(AssistantConversation.userId, args.userId),
      ),
    )
    .returning({ id: AssistantConversation.id });
  return deleted.length > 0;
}

export function loadMessages(db: DbOrTx, conversationId: string) {
  return db
    .select()
    .from(AssistantMessage)
    .where(eq(AssistantMessage.conversationId, conversationId))
    .orderBy(AssistantMessage.seq);
}

export async function appendMessage(
  db: DbOrTx,
  message: {
    conversationId: string;
    role: MessageRow["role"];
    kind: MessageRow["kind"];
    content: unknown[];
    text?: string;
    tools?: (ToolResultView & { toolUseId: string })[];
    planIds?: string[];
  },
) {
  return db.transaction(async (tx) => {
    // Locks the conversation row, so parallel appends get distinct seq numbers.
    await tx
      .update(AssistantConversation)
      .set({ updatedAt: new Date() })
      .where(eq(AssistantConversation.id, message.conversationId));
    const [last] = await tx
      .select({ seq: max(AssistantMessage.seq) })
      .from(AssistantMessage)
      .where(eq(AssistantMessage.conversationId, message.conversationId));
    const [row] = await tx
      .insert(AssistantMessage)
      .values({ ...message, seq: (last?.seq ?? 0) + 1 })
      .returning();
    if (!row) throw new Error("Message insert returned no row.");
    return row;
  });
}

export async function setReportedPlans(
  db: DbOrTx,
  conversationId: string,
  reportedPlans: Record<string, PlanStatus>,
) {
  await db
    .update(AssistantConversation)
    .set({ reportedPlans })
    .where(eq(AssistantConversation.id, conversationId));
}

export async function recordUsage(
  db: DbOrTx,
  args: Owner & {
    conversationId: string;
    model: string;
    usage: TokenUsage;
  },
) {
  const costMillicents = usageCostMillicents(args.model, args.usage);
  await db.insert(AssistantUsage).values({
    workspaceId: args.workspaceId,
    userId: args.userId,
    conversationId: args.conversationId,
    model: args.model,
    ...args.usage,
    costMillicents,
  });
  return costMillicents;
}

export function startOfMonthUtc(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// What the workspace's assistant cost this calendar month (UTC), in millicents.
export async function monthSpentMillicents(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
) {
  const [row] = await db
    .select({ total: sum(AssistantUsage.costMillicents) })
    .from(AssistantUsage)
    .where(
      and(
        eq(AssistantUsage.workspaceId, workspaceId),
        gte(AssistantUsage.createdAt, startOfMonthUtc(now)),
      ),
    );
  return Number(row?.total ?? 0);
}

// Prompts this user sent in any conversation since `since`. The rate limit counts them.
export async function countPromptsSince(
  db: DbOrTx,
  userId: string,
  since: Date,
) {
  const [row] = await db
    .select({ prompts: count() })
    .from(AssistantMessage)
    .innerJoin(
      AssistantConversation,
      eq(AssistantConversation.id, AssistantMessage.conversationId),
    )
    .where(
      and(
        eq(AssistantConversation.userId, userId),
        eq(AssistantMessage.kind, "prompt"),
        gte(AssistantMessage.createdAt, since),
      ),
    );
  return row?.prompts ?? 0;
}

export function millicentsToCents(millicents: number) {
  return Math.ceil(millicents / 1000);
}
