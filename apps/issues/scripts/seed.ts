// Adds Issues data to the shared demo workspace Acme: two teams and sample issues on the board.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
import { and, eq, sql } from "drizzle-orm";
import { comment, issue, issueLabel } from "~/features/issues/server/schema";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import { seedWorkspace } from "~/features/workspaces/server/service";
import { db, pool } from "~/platform/db";

const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";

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
const workspaceId = workspace.id;

// Starts over: issues, comments and labels go with their team and workspace rows.
await db.transaction(async (tx) => {
  await tx.delete(issue).where(eq(issue.workspaceId, workspaceId));
  await tx.delete(team).where(eq(team.workspaceId, workspaceId));
  await tx.delete(label).where(eq(label.workspaceId, workspaceId));
  await tx
    .delete(workflowState)
    .where(eq(workflowState.workspaceId, workspaceId));
  await seedWorkspace(tx, workspaceId, "Webshop");
  await tx.insert(team).values({ workspaceId, key: "APP", name: "Mobile app" });
});
const teams = await db
  .select()
  .from(team)
  .where(eq(team.workspaceId, workspaceId));
const states = await db
  .select()
  .from(workflowState)
  .where(eq(workflowState.workspaceId, workspaceId));
const labels = await db
  .select()
  .from(label)
  .where(eq(label.workspaceId, workspaceId));
const teamId = (key: string) => teams.find((t) => t.key === key)?.id ?? "";
const stateId = (name: string) => states.find((s) => s.name === name)?.id ?? "";
const labelId = (name: string) => labels.find((l) => l.name === name)?.id ?? "";

const samples: [string, string, string, number, string[], boolean, string][] = [
  ["WEB", "Backlog", "Gift cards at checkout", 4, ["Feature"], false, ""],
  [
    "WEB",
    "Backlog",
    "Compare up to three products side by side",
    0,
    ["Feature"],
    false,
    "",
  ],
  [
    "WEB",
    "Todo",
    "Show delivery date on the product page",
    3,
    ["Feature"],
    true,
    "Use the warehouse cut-off time. Orders after 14:00 ship the next day.",
  ],
  [
    "WEB",
    "Todo",
    "Coupon field accepts expired codes",
    2,
    ["Bug"],
    false,
    "Steps:\n\n1. Add any product\n2. Enter `SUMMER24`\n3. The discount applies, but the code ended in August",
  ],
  [
    "APP",
    "Todo",
    "Dark mode for the order history",
    4,
    ["Improvement"],
    false,
    "",
  ],
  [
    "WEB",
    "In Progress",
    "Refund webhook marks the order paid twice",
    1,
    ["Bug"],
    true,
    "The payment provider retries the webhook. We do not check the event id.",
  ],
  [
    "APP",
    "In Progress",
    "Sign in with Google on the mobile app",
    2,
    ["Feature"],
    true,
    "",
  ],
  [
    "WEB",
    "In Review",
    "Export orders to CSV from the admin",
    3,
    ["Feature"],
    true,
    "",
  ],
  [
    "WEB",
    "Done",
    "Faster search on the catalog page",
    2,
    ["Improvement"],
    true,
    "",
  ],
  ["APP", "Done", "Push note when an order ships", 0, [], false, ""],
];
let order = 0;
for (const [
  key,
  stateName,
  title,
  priority,
  labelNames,
  mine,
  description,
] of samples) {
  const [counter] = await db
    .select({ next: team.nextNumber })
    .from(team)
    .where(and(eq(team.id, teamId(key)), eq(team.workspaceId, workspaceId)));
  const number = counter?.next ?? 1;
  await db
    .update(team)
    .set({ nextNumber: number + 1 })
    .where(eq(team.id, teamId(key)));
  const closed = stateName === "Done";
  const [row] = await db
    .insert(issue)
    .values({
      workspaceId,
      teamId: teamId(key),
      number,
      title,
      description,
      stateId: stateId(stateName),
      priority,
      assigneeId: mine ? owner.id : null,
      creatorId: owner.id,
      sortOrder: (order += 1024),
      completedAt: closed ? new Date() : null,
    })
    .returning({ id: issue.id });
  if (!row) continue;
  for (const name of labelNames) {
    await db
      .insert(issueLabel)
      .values({ issueId: row.id, labelId: labelId(name) });
  }
  if (title.startsWith("Refund")) {
    await db.insert(comment).values({
      issueId: row.id,
      authorId: owner.id,
      body: "Seen on **staging** too. The second call comes 30 s after the first.",
    });
  }
}
console.info(`Seeded ${samples.length} issues in ${WORKSPACE}.`);
await pool.end();
