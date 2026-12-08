import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import { campaignTable } from "~/features/campaigns/server/service";
import {
  applyNow,
  approve,
  listChanges,
  propose,
  reject,
} from "~/features/changes/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const userId = randomUUID();
const actor = { workspaceId, userId };
const agent = { ...actor, agentName: "Claude Code" };
let campaign: { accountId: string; campaignId: string; dailyBudget: number };

async function current() {
  const { rows } = await campaignTable(db, workspaceId, "today");
  const row = rows.find((item) => item.id === campaign.campaignId);
  if (!row) throw new Error("The campaign is gone.");
  return row;
}

beforeAll(async () => {
  await connectDemoAccount(db, { ...actor, platform: "google", name: "Test" });
  const { rows } = await campaignTable(db, workspaceId, "today");
  const first = rows.find((row) => row.status === "active");
  if (!first) throw new Error("No active demo campaign.");
  campaign = {
    accountId: first.accountId,
    campaignId: first.id,
    dailyBudget: first.dailyBudget,
  };
});

afterAll(async () => {
  await db.delete(adAccount).where(eq(adAccount.workspaceId, workspaceId));
  await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspaceId));
  await pool.end();
});

describe("changes", () => {
  it("runs a change from the app at once and keeps the old value", async () => {
    const row = await applyNow(db, actor, {
      ...campaign,
      after: { kind: "budget", dailyBudget: campaign.dailyBudget + 500 },
    });
    expect(row?.status).toBe("applied");
    expect(row?.before).toEqual({
      kind: "budget",
      dailyBudget: campaign.dailyBudget,
    });
    expect((await current()).dailyBudget).toBe(campaign.dailyBudget + 500);
  });

  it("keeps an agent's change waiting until someone approves it", async () => {
    const proposal = await propose(db, agent, {
      ...campaign,
      after: { kind: "status", status: "paused" },
      reason: "Too expensive.",
    });
    expect((await current()).status).toBe("active");
    await approve(db, actor, proposal.id);
    expect((await current()).status).toBe("paused");
    const [row] = await listChanges(db, workspaceId, { limit: 1 });
    expect(row).toMatchObject({
      status: "applied",
      agentName: "Claude Code",
      decidedBy: userId,
    });
  });

  it("changes nothing when a proposal is rejected, and refuses a second decision", async () => {
    const proposal = await propose(db, agent, {
      ...campaign,
      after: { kind: "budget", dailyBudget: 99_900 },
    });
    await reject(db, actor, proposal.id);
    expect((await current()).dailyBudget).toBe(campaign.dailyBudget + 500);
    await expect(approve(db, actor, proposal.id)).rejects.toThrow(
      "already decided",
    );
  });

  it("refuses a proposal that changes nothing", async () => {
    await expect(
      propose(db, agent, {
        ...campaign,
        after: { kind: "status", status: "paused" },
      }),
    ).rejects.toThrow("already has this value");
  });

  it("refuses campaigns of another workspace", async () => {
    await expect(
      applyNow(
        db,
        { workspaceId: randomUUID(), userId },
        {
          ...campaign,
          after: { kind: "status", status: "active" },
        },
      ),
    ).rejects.toThrow("No such ad account");
  });
});
