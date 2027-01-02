import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { adAccount } from "~/features/accounts/server/schema";
import {
  accountsWithAccess,
  disconnectAccount,
} from "~/features/accounts/server/service";
import { monthBudget } from "~/features/budget/server/schema";
import { monthOverview } from "~/features/budget/server/service";
import {
  campaignDetail,
  campaignTable,
} from "~/features/campaigns/server/service";
import { applyNow, propose } from "~/features/changes/server/service";
import {
  connectGoogleAccount,
  googleChoices,
} from "~/features/google/server/accounts";
import { forgetAccessToken, saveLogin } from "~/features/google/server/logins";
import { googleLogin } from "~/features/google/server/schema";
import { startFakeGoogle } from "~/features/google/testing/fake-google";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const SHOP = "111-222-3333";
const BIKES = "777-888-9999";

let google: Awaited<ReturnType<typeof startFakeGoogle>>;
let actor: { workspaceId: string; userId: string };
let loginId: string;
let refreshToken: string;

beforeAll(async () => {
  google = await startFakeGoogle(Number(new URL(env.GOOGLE_FAKE_URL!).port));
});

beforeEach(async () => {
  actor = { workspaceId: randomUUID(), userId: randomUUID() };
  refreshToken = google.newRefreshToken();
  loginId = await saveLogin(db, {
    workspaceId: actor.workspaceId,
    email: "mari.tamm@gmail.example",
    refreshToken,
  });
});

afterEach(async () => {
  google.refuseWith(null);
  const { workspaceId } = actor;
  await db.delete(adAccount).where(eq(adAccount.workspaceId, workspaceId));
  await db.delete(googleLogin).where(eq(googleLogin.workspaceId, workspaceId));
  await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspaceId));
});

afterAll(async () => {
  await google.close();
  await pool.end();
});

async function connect(externalId: string) {
  await connectGoogleAccount(db, { ...actor, loginId, externalId });
  const accounts = await accountsWithAccess(db, actor.workspaceId);
  return accounts.find((row) => row.externalId === externalId)!;
}

describe("a real Google Ads account", () => {
  it("stores the sign-in sealed and lists own and managed accounts", async () => {
    const [row] = await db
      .select()
      .from(googleLogin)
      .where(eq(googleLogin.id, loginId));
    expect(String(row?.refreshToken)).toMatch(/^enc:v1:/);
    const { accounts } = await googleChoices(db, actor.workspaceId, loginId);
    expect(accounts.map((account) => account.externalId)).toEqual([
      BIKES,
      SHOP,
    ]);
    await expect(
      googleChoices(db, randomUUID(), loginId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("reads campaigns, spend and ads, and counts a removed campaign", async () => {
    const account = await connect(SHOP);
    const table = await campaignTable(db, actor.workspaceId, "7d");
    expect(
      table.rows.map(({ name, kind, status, ended, dailyBudget, spend }) => ({
        name,
        kind,
        status,
        ended,
        dailyBudget,
        spend,
      })),
    ).toEqual([
      {
        name: "Winter tyres",
        kind: "Search",
        status: "active",
        ended: false,
        dailyBudget: 2000,
        spend: 7 * 1234,
      },
      {
        name: "Tyre hotel",
        kind: "Performance max",
        status: "paused",
        ended: false,
        dailyBudget: 1250,
        spend: 0,
      },
      {
        name: "Old campaign",
        kind: "Smart",
        status: "paused",
        ended: true,
        dailyBudget: 500,
        spend: 700,
      },
    ]);
    const month = await monthOverview(db, actor.workspaceId);
    expect(month.total.spent).toBe(
      month.days.reduce((sum, day) => sum + day.google, 0),
    );
    const detail = await campaignDetail(
      db,
      actor.workspaceId,
      account.id,
      "501",
    );
    expect(detail.ads[0]).toMatchObject({
      headline: "Winter tyres fitted today | We come to you",
      body: "Book a time online.",
      link: "https://shop.example/winter",
    });
  });

  it("names the manager account when access goes through one", async () => {
    await connect(BIKES);
    google.searches.length = 0;
    await campaignTable(db, actor.workspaceId, "today");
    expect(google.searches.length).toBeGreaterThan(0);
    expect(
      google.searches.every((row) => row.loginCustomerId === "4445556666"),
    ).toBe(true);
  });

  it("refuses every change", async () => {
    const account = await connect(SHOP);
    const input = {
      accountId: account.id,
      campaignId: "501",
      after: { kind: "budget" as const, dailyBudget: 99_900 },
    };
    await expect(applyNow(db, actor, input)).rejects.toThrow("only reads");
    await expect(
      propose(db, { ...actor, agentName: "Claude Code" }, input),
    ).rejects.toThrow("only reads");
  });

  it("says that Google has not approved access yet", async () => {
    google.refuseWith("CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION");
    await expect(googleChoices(db, actor.workspaceId, loginId)).rejects.toThrow(
      "has not approved Soroi Ads",
    );
  });

  it("marks a sign-in that Google ended, and a new sign-in repairs it", async () => {
    await connect(SHOP);
    google.refreshTokens.clear();
    google.accessTokens.clear();
    forgetAccessToken(loginId);
    await expect(campaignTable(db, actor.workspaceId, "30d")).rejects.toThrow(
      "connect Google Ads again",
    );
    const [lost] = await accountsWithAccess(db, actor.workspaceId);
    expect(lost?.lostAt).not.toBeNull();
    await saveLogin(db, {
      workspaceId: actor.workspaceId,
      email: "mari.tamm@gmail.example",
      refreshToken: google.newRefreshToken(),
    });
    const table = await campaignTable(db, actor.workspaceId, "30d");
    expect(table.rows.length).toBe(3);
  });

  it("gives the access back to Google with the last account", async () => {
    const shop = await connect(SHOP);
    const bikes = await connect(BIKES);
    await disconnectAccount(db, actor.workspaceId, shop.id);
    expect(google.refreshTokens.has(refreshToken)).toBe(true);
    await disconnectAccount(db, actor.workspaceId, bikes.id);
    expect(google.refreshTokens.has(refreshToken)).toBe(false);
  });
});
