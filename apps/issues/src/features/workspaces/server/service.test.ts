import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { issue } from "~/features/issues/server/schema";
import {
  addComment,
  createIssue,
  issueByRef,
} from "~/features/issues/server/service";
import {
  createState,
  deleteState,
  ensureWorkspaceSetup,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import { db, pool } from "~/platform/db";

afterAll(async () => {
  await pool.end();
});

describe("custom statuses", () => {
  it("adds a status into its group and moves issues when one is deleted", async () => {
    const workspace = randomUUID();
    await ensureWorkspaceSetup(workspace, "Web");
    await createState(workspace, { name: "QA", kind: "started", tone: "teal" });
    const { states, teams } = await workspaceOverview(workspace);
    expect(states.map((s) => s.name)).toEqual([
      "Backlog",
      "Todo",
      "In Progress",
      "In Review",
      "QA",
      "Done",
      "Canceled",
    ]);

    const review = states.find((s) => s.name === "In Review");
    const created = await createIssue(workspace, randomUUID(), {
      teamId: teams[0]?.id ?? "",
      title: "Check the cart",
      description: "",
      stateId: review?.id,
      priority: 0,
      assigneeId: null,
      labelIds: [],
    });
    await deleteState(workspace, review?.id ?? "");
    const [moved] = await db
      .select({ stateId: issue.stateId })
      .from(issue)
      .where(eq(issue.id, created.id));
    expect(moved?.stateId).toBe(
      states.find((s) => s.name === "In Progress")?.id,
    );
  });

  it("keeps the last status of a group", async () => {
    const workspace = randomUUID();
    await ensureWorkspaceSetup(workspace, "Web");
    const { states } = await workspaceOverview(workspace);
    const done = states.find((s) => s.kind === "completed");
    await expect(deleteState(workspace, done?.id ?? "")).rejects.toThrow(
      "Keep at least one completed status",
    );
  });
});

it("keeps one issue and one comment when a save is sent again", async () => {
  const workspace = randomUUID();
  const viewer = randomUUID();
  await ensureWorkspaceSetup(workspace, "Web");
  const { teams } = await workspaceOverview(workspace);
  const input = {
    id: randomUUID(),
    teamId: teams[0]?.id ?? "",
    title: "Fix the cart",
    description: "",
    priority: 0 as const,
    assigneeId: null,
    labelIds: [],
  };
  const first = await createIssue(workspace, viewer, input);
  const again = await createIssue(workspace, viewer, {
    ...input,
    title: "Fix the basket",
  });
  expect(again).toEqual(first);

  const comment = { id: randomUUID(), issueId: first.id, body: "Done" };
  await addComment(workspace, viewer, comment);
  await addComment(workspace, viewer, comment);
  await expect(addComment(workspace, randomUUID(), comment)).rejects.toThrow(
    "No such comment",
  );
  const saved = await issueByRef(workspace, first.identifier);
  expect(saved.title).toBe("Fix the basket");
  expect(saved.comments).toMatchObject([{ body: "Done" }]);

  const other = randomUUID();
  await ensureWorkspaceSetup(other, "Other");
  const elsewhere = await workspaceOverview(other);
  await expect(
    createIssue(other, viewer, {
      ...input,
      teamId: elsewhere.teams[0]?.id ?? "",
    }),
  ).rejects.toThrow("No such issue");
});
