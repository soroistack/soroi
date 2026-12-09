import { count, inArray } from "drizzle-orm";
import { deck } from "~/features/decks/server/schema";
import { db } from "~/platform/db";

// Decks per workspace, for the workspace switcher.
export async function deckCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: deck.workspaceId, items: count() })
    .from(deck)
    .where(inArray(deck.workspaceId, workspaceIds))
    .groupBy(deck.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
