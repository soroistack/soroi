import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import { monthOverview } from "~/features/budget/server/service";
import { resultsOverview } from "~/features/campaigns/server/results";
import { campaignTable } from "~/features/campaigns/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const actor = { workspaceId, userId: randomUUID() };

// New Year in Tallinn. New York still has the evening of 31 December.
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T02:00:00Z") });
  await Promise.all([
    connectDemoAccount(db, { ...actor, platform: "google", name: "Tallinn" }),
    connectDemoAccount(db, { ...actor, platform: "meta", name: "New York" }),
  ]);
  await db
    .update(adAccount)
    .set({ timeZone: "America/New_York" })
    .where(
      and(
        eq(adAccount.workspaceId, workspaceId),
        eq(adAccount.platform, "meta"),
      ),
    );
});

afterAll(async () => {
  vi.useRealTimers();
  await db.delete(adAccount).where(eq(adAccount.workspaceId, workspaceId));
  await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspaceId));
  await pool.end();
});

describe("month with ad accounts in two time zones", () => {
  it("does not count December of the account that is behind as January", async () => {
    const month = await monthOverview(db, workspaceId);
    expect(month.today).toBe("2027-01-01");
    const meta = month.platforms.find((row) => row.platform === "meta");
    expect(meta?.spent).toBe(0);
    const table = await campaignTable(db, workspaceId, "month");
    expect(table.totals.spend).toBe(month.total.spent);
  });

  it("shows the same spend in the tiles and in the table", async () => {
    for (const range of ["today", "7d", "month"] as const) {
      const table = await campaignTable(db, workspaceId, range);
      const tiles = await resultsOverview(db, workspaceId, range);
      expect(tiles.current.spend).toBe(table.totals.spend);
    }
  });

  it("does not forecast spend of boosts that ended", async () => {
    const month = await monthOverview(db, workspaceId);
    const { rows } = await campaignTable(db, workspaceId, "30d");
    const running = rows.filter(
      (row) => row.platform === "meta" && row.status === "active" && !row.ended,
    );
    const meta = month.platforms.find((row) => row.platform === "meta");
    expect(meta?.activeDaily).toBe(
      running.reduce((sum, row) => sum + row.dailyBudget, 0),
    );
  });
});
