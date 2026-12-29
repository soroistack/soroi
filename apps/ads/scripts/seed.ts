import { eq, sql } from "drizzle-orm";
import { connectDemoAccount } from "~/features/accounts/server/service";
import { saveBudget, saveResultName } from "~/features/budget/server/service";
import { campaignTable } from "~/features/campaigns/server/service";
import { propose, reject } from "~/features/changes/server/service";
import { boostChange, listPages } from "~/features/pages/server/service";
import {
  addItem,
  addProfile,
  decideItem,
  finishRun,
  logStep,
  saveBrief,
  startRun,
} from "~/features/social/server/service";
import { db, pool } from "~/platform/db";
import {
  adAccount,
  change,
  monthBudget,
  socialProfile,
  socialRun,
} from "~/platform/schema";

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

await db.delete(socialRun).where(eq(socialRun.workspaceId, workspace.id));
await db
  .delete(socialProfile)
  .where(eq(socialProfile.workspaceId, workspace.id));
await saveBrief(
  db,
  actor,
  "We change tyres at the customer's door in Tallinn and store the other set. Look for people who ask about winter tyres, storage or a slow puncture. Short, friendly answers. Say that it is our own shop.",
);
await addProfile(db, actor, { network: "reddit", handle: "acme_tyres" });
await addProfile(db, actor, { network: "x", handle: "acmetyres" });
const run = await startRun(db, agent);
await logStep(db, workspace.id, run.id, "Read the brief and 2 accounts.");
await logStep(
  db,
  workspace.id,
  run.id,
  "Searched Reddit for tyre storage in Tallinn. 14 threads, 2 fit.",
);
await logStep(
  db,
  workspace.id,
  run.id,
  "Searched Hacker News for studded tyres. 6 threads, 1 fits.",
);
await addItem(db, workspace.id, run.id, {
  kind: "reply",
  network: "reddit",
  url: "https://www.reddit.com/r/Eesti/comments/demo1/",
  title: "Where do you keep your summer tyres if you live in a flat?",
  why: "Asks for storage in Tallinn, which is our second service.",
  draft:
    "A dry cellar works if you have one: clean them first and stack them flat. If not, most tyre shops store a set over the winter. I run one of them in Tallinn, we pick the tyres up when we change them at your door. Ask if you want to know what it costs.",
});
await addItem(db, workspace.id, run.id, {
  kind: "reply",
  network: "hackernews",
  url: "https://news.ycombinator.com/item?id=1",
  title: "Ask HN: Are studded tyres worth it in a city?",
  why: "We answer this question every November.",
  draft: "",
});
const skipped = await addItem(db, workspace.id, run.id, {
  kind: "reply",
  network: "reddit",
  url: "https://www.reddit.com/r/Eesti/comments/demo2/",
  title: "Slow puncture, can I drive to Tartu?",
  why: "Someone needs a quick answer about a puncture.",
  draft: "Check the pressure first. Under 1.6 bar I would not drive that far.",
});
if (skipped) {
  await decideItem(db, actor, {
    itemId: skipped.id,
    status: "skipped",
    text: "",
  });
}
await finishRun(db, workspace.id, run.id, {
  summary: "3 threads from Reddit and Hacker News. Nothing new on X.",
  failed: false,
});

await pool.end();
console.info(`Seeded Google and Meta demo accounts in ${WORKSPACE}.`);
