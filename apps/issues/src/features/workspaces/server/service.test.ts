import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { issue } from "~/features/issues/server/schema";
import { createIssue } from "~/features/issues/server/service";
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
