import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import {
  campaignDetail,
  campaignTable,
} from "~/features/campaigns/server/service";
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

  it("runs a proposal once when two people approve it at the same time", async () => {
    const ad = {
      kind: "ad" as const,
      headline: "Approved twice",
      body: "",
      cta: "Book now",
      link: "https://acme-tyres.test/",
      postId: null,
      postTitle: null,
    };
    const proposal = await propose(db, agent, { ...campaign, after: ad });
    const results = await Promise.allSettled([
      approve(db, actor, proposal.id),
      approve(db, actor, proposal.id),
    ]);
    expect(results.map((row) => row.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    const { ads } = await campaignDetail(
      db,
      workspaceId,
      campaign.accountId,
      campaign.campaignId,
    );
    expect(ads.filter((row) => row.headline === ad.headline)).toHaveLength(1);
  });

  it("changes nothing on the platform when the decision cannot be saved", async () => {
    const { dailyBudget } = await current();
    const after = { kind: "budget" as const, dailyBudget: dailyBudget + 700 };
    const broken = { workspaceId, userId: "not-a-uuid" };
    await expect(
      applyNow(db, broken, { ...campaign, after }),
    ).rejects.toThrow();
    const proposal = await propose(db, agent, { ...campaign, after });
    await expect(approve(db, broken, proposal.id)).rejects.toThrow();
    expect((await current()).dailyBudget).toBe(dailyBudget);
    await reject(db, actor, proposal.id);
  });

  it("refuses to approve a cut that became a raise", async () => {
    const { dailyBudget } = await current();
    const proposal = await propose(db, agent, {
      ...campaign,
      after: { kind: "budget", dailyBudget: dailyBudget - 500 },
    });
    await applyNow(db, actor, {
      ...campaign,
      after: { kind: "budget", dailyBudget: dailyBudget - 1_000 },
    });
    await expect(approve(db, actor, proposal.id)).rejects.toThrow(
      "changed after this was proposed",
    );
    expect((await current()).dailyBudget).toBe(dailyBudget - 1_000);
  });

  it("keeps one proposal when an agent sends it again", async () => {
    const input = {
      ...campaign,
      after: { kind: "budget" as const, dailyBudget: 4_200 },
    };
    const [first, second] = await Promise.all([
      propose(db, agent, input),
      propose(db, agent, input),
    ]);
    expect(second.id).toBe(first.id);
    await reject(db, actor, first.id);
  });

  it("keeps database errors out of the history", async () => {
    const proposal = await propose(db, agent, {
      ...campaign,
      after: { kind: "budget", dailyBudget: 3_000_000_000 },
    });
    await expect(approve(db, actor, proposal.id)).rejects.toThrow();
    const row = (await listChanges(db, workspaceId)).find(
      (item) => item.id === proposal.id,
    );
    expect(row?.status).toBe("failed");
    expect(row?.error).not.toMatch(/mock_campaign|params/);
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
    const { dailyBudget } = await current();
    const proposal = await propose(db, agent, {
      ...campaign,
      after: { kind: "budget", dailyBudget: dailyBudget + 100 },
    });
    const stranger = { workspaceId: randomUUID(), userId };
    for (const decide of [approve, reject]) {
      await expect(decide(db, stranger, proposal.id)).rejects.toThrow(
        "No such change",
      );
    }
    expect((await current()).dailyBudget).toBe(dailyBudget);
  });
});
