import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import { campaignTable } from "~/features/campaigns/server/service";
import {
  approve,
  listChanges,
  propose,
} from "~/features/changes/server/service";
import { boostChange, listPages } from "~/features/pages/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const userId = randomUUID();
const actor = { workspaceId, userId };

beforeAll(async () => {
  await connectDemoAccount(db, { ...actor, platform: "meta", name: "Test" });
});

afterAll(async () => {
  await db.delete(adAccount).where(eq(adAccount.workspaceId, workspaceId));
  await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspaceId));
  await pool.end();
});

describe("boosts", () => {
  it("starts a boost only after approval and links the change to the new campaign", async () => {
    const { pages } = await listPages(db, workspaceId);
    const page = pages[0];
    const post = page?.posts.find((row) => row.boosts.length === 0);
    if (!page || !post) throw new Error("No demo post without a boost.");

    const change = await boostChange(db, workspaceId, {
      accountId: page.accountId,
      postId: post.id,
      dailyBudget: 900,
      days: 3,
    });
    const proposal = await propose(
      db,
      { ...actor, agentName: "Claude Code" },
      change,
    );
    const waiting = await listPages(db, workspaceId);
    expect(
      waiting.pages
        .flatMap((row) => row.posts)
        .find((row) => row.id === post.id)?.waiting,
    ).toBe(true);
    const before = await campaignTable(db, workspaceId, "today");
    expect(before.rows.some((row) => row.postId === post.id)).toBe(false);

    await approve(db, actor, proposal.id);
    const after = await campaignTable(db, workspaceId, "today");
    const boost = after.rows.find((row) => row.postId === post.id);
    expect(boost).toMatchObject({ dailyBudget: 900, status: "active" });
    expect(boost?.endDay).not.toBeNull();
    const [row] = await listChanges(db, workspaceId, { limit: 1 });
    expect(row).toMatchObject({ status: "applied", campaignId: boost?.id });
  });
});
