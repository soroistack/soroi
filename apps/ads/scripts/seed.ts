import { eq, sql } from "drizzle-orm";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { saveBudget, saveResultName } from "~/features/budget/server/service";
import { campaignTable } from "~/features/campaigns/server/service";
import { propose, reject } from "~/features/changes/server/service";
import { boostChange, listPages } from "~/features/pages/server/service";
import { db, pool } from "~/platform/db";
import { adAccount, change, monthBudget } from "~/platform/schema";

// Demo Google and Meta accounts for the Acme workspace, with a month budget, some history and
// three proposals from an agent. The people and the workspace come from the account seed:
// run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";
const SITE = "https://acme-tyres.test";

const workspace = await db
  .execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
  .then((result) => result.rows[0]);
const owner = await db
  .execute<{ id: string }>(
    sql`select id from auth.users where email = ${OWNER}`,
  )
  .then((result) => result.rows[0]);
if (!workspace || !owner) {
  throw new Error(
    "No Acme workspace or Mari. Run `pnpm seed` in apps/account first.",
  );
}
const actor = { workspaceId: workspace.id, userId: owner.id };

await db.delete(adAccount).where(eq(adAccount.workspaceId, workspace.id));
await db.delete(monthBudget).where(eq(monthBudget.workspaceId, workspace.id));
await saveBudget(db, workspace.id, owner.id, {
  currency: "EUR",
  google: 2_000_00,
  meta: 1_000_00,
});
await saveResultName(db, workspace.id, owner.id, "booking");
await connectDemoAccount(db, {
  ...actor,
  platform: "google",
  name: "Acme Tyres",
  link: SITE,
});
await connectDemoAccount(db, {
  ...actor,
  platform: "meta",
  name: "Acme Tyres on Meta",
  link: SITE,
});

const { rows } = await campaignTable(db, workspace.id, "30d");
const campaign = (name: string) => {
  const found = rows.find((row) => row.name === name);
  if (!found) throw new Error(`No demo campaign ${name}.`);
  return { accountId: found.accountId, campaignId: found.id };
};

// History from last week, backdated.
const hourAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
await db.insert(change).values([
  {
    workspaceId: workspace.id,
    ...campaign("Search: winter tyres"),
    campaignName: "Search: winter tyres",
    kind: "budget",
    before: { kind: "budget", dailyBudget: 2000 },
    after: { kind: "budget", dailyBudget: 3000 },
    status: "applied",
    createdBy: owner.id,
    createdAt: hourAgo(24 * 6),
    decidedBy: owner.id,
    decidedAt: hourAgo(24 * 6),
  },
  {
    workspaceId: workspace.id,
    ...campaign("Display: remarketing"),
    campaignName: "Display: remarketing",
    kind: "status",
    before: { kind: "status", status: "active" },
    after: { kind: "status", status: "paused" },
    reason: "Cost per booking was over 30 €.",
    status: "applied",
    agentName: "Claude Code",
    createdBy: owner.id,
    createdAt: hourAgo(24 * 3),
    decidedBy: owner.id,
    decidedAt: hourAgo(24 * 3 - 1),
  },
]);

const agent = { ...actor, agentName: "Claude Code" };
const old = await propose(db, agent, {
  ...campaign("Lookalike: past customers"),
  after: { kind: "status", status: "active" },
  reason: "Try it again before the winter rush.",
});
await reject(db, actor, old.id);
await db
  .update(change)
  .set({ createdAt: hourAgo(30), decidedAt: hourAgo(29) })
  .where(eq(change.id, old.id));
await propose(db, agent, {
  ...campaign("Search: winter tyres"),
  after: { kind: "budget", dailyBudget: 4500 },
  reason:
    "Best cost per result in the account (about 10 € against 17 € on Meta), and it spends most of its budget every day.",
});
await propose(db, agent, {
  ...campaign("Reels: tyre hotel"),
  after: { kind: "status", status: "paused" },
  reason:
    "Over 25 € per result in 30 days. The tyre hotel season ends next week.",
});
const { pages } = await listPages(db, workspace.id);
const hotelPost = pages
  .flatMap((page) => page.posts.map((post) => ({ page, post })))
  .find(({ post }) => post.text.startsWith("Clean, dry and labelled"));
if (!hotelPost) throw new Error("No demo post about the tyre hotel.");
await propose(
  db,
  agent,
  await boostChange(db, workspace.id, {
    accountId: hotelPost.page.accountId,
    postId: hotelPost.post.id,
    dailyBudget: 700,
    days: 5,
    reason: "The best liked post this month, with 132 reactions.",
  }),
);

await pool.end();
console.info(`Seeded Google and Meta demo accounts in ${WORKSPACE}.`);
