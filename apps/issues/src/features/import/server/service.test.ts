import { randomUUID } from "node:crypto";
import type { ImportedIssue } from "~/features/import/imported-issue";
import { asc, eq } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import { importIssues, knownIssues } from "~/features/import/server/service";
import { issue } from "~/features/issues/server/schema";
import { createIssue, updateIssue } from "~/features/issues/server/service";
import {
  ensureWorkspaceSetup,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import { db, pool } from "~/platform/db";

afterAll(async () => {
  await pool.end();
});

const row = (number: number, title: string): ImportedIssue => ({
  importId: `VEL-${number}`,
  team: { key: "VEL", name: "Velo" },
  number,
  title,
  description: "",
  state: { name: "Ootel", kind: "started" },
  priority: 0,
  assigneeId: randomUUID(),
  labels: ["Töökoda"],
  createdAt: null,
  completedAt: null,
});

const issuesOf = (workspaceId: string) =>
  db
    .select({ id: issue.id, number: issue.number, title: issue.title })
    .from(issue)
    .where(eq(issue.workspaceId, workspaceId))
    .orderBy(asc(issue.number));

it("a second import updates, makes no duplicates and keeps edits made here", async () => {
  const workspace = randomUUID();
  const user = randomUUID();
  await ensureWorkspaceSetup(workspace, "Pood");
  const send = (...issues: ImportedIssue[]) =>
    importIssues(workspace, user, { source: "linear", issues });

  await send(row(3, "Kett"), row(7, "Pidur"));
  const first = await issuesOf(workspace);
  expect(first.map((i) => i.number)).toEqual([3, 7]);

  await updateIssue(workspace, user, { id: first[1]?.id ?? "", title: "Oma" });
  const ids = { source: "linear" as const, importIds: ["VEL-3", "VEL-7"] };
  const known = await knownIssues(workspace, ids);
  expect(new Map(known.issues.map((i) => [i.importId, i.edited]))).toEqual(
    new Map([
      ["VEL-3", false],
      ["VEL-7", true],
    ]),
  );

  const done = { name: "Done", kind: "completed" as const };
  const closedAt = async () =>
    (
      await db
        .select({ at: issue.completedAt })
        .from(issue)
        .where(eq(issue.id, first[0]?.id ?? ""))
    )[0]?.at;
  await send({ ...row(3, "Kett"), state: done });
  const closed = await closedAt();
  await send({ ...row(3, "Kett"), state: done });
  expect(await closedAt()).toEqual(closed);

  await send(row(3, "Uus kett"), row(7, "Uus pidur"), row(5, "Hiljem"));
  expect((await issuesOf(workspace)).map((i) => [i.number, i.title])).toEqual([
    [3, "Uus kett"],
    [7, "Oma"],
    [8, "Hiljem"],
  ]);

  const { teams, states, labels } = await workspaceOverview(workspace);
  expect(teams.map((t) => t.key)).toEqual(["POO", "VEL"]);
  expect(states.map((s) => s.name)).toEqual([
    "Backlog",
    "Todo",
    "In Progress",
    "In Review",
    "Ootel",
    "Done",
    "Canceled",
  ]);
  expect(labels.filter((l) => l.name === "Töökoda")).toHaveLength(1);
  const next = await createIssue(workspace, user, {
    teamId: teams[1]?.id ?? "",
    title: "Next",
    description: "",
    priority: 0,
    assigneeId: null,
    labelIds: [],
  });
  expect(next.identifier).toBe("VEL-9");
  // The same ids in another workspace are other issues.
  expect((await knownIssues(randomUUID(), ids)).issues).toEqual([]);
});

it("lets people add issues while an import runs", async () => {
  const workspace = randomUUID();
  const user = randomUUID();
  await ensureWorkspaceSetup(workspace, "Pood");
  await importIssues(workspace, user, {
    source: "linear",
    issues: [row(1, "Esimene")],
  });
  const { teams } = await workspaceOverview(workspace);
  const teamId = teams.find((t) => t.key === "VEL")?.id ?? "";
  await Promise.all([
    importIssues(workspace, user, {
      source: "linear",
      issues: Array.from({ length: 60 }, (_, at) => row(at + 2, `Uus ${at}`)),
    }),
    ...Array.from({ length: 5 }, () =>
      createIssue(workspace, user, {
        teamId,
        title: "Tagasiside",
        description: "",
        priority: 0,
        assigneeId: null,
        labelIds: [],
      }),
    ),
  ]);
  expect(await issuesOf(workspace)).toHaveLength(66);
});

it("keeps an edit that is saved while the import runs", async () => {
  const workspace = randomUUID();
  const user = randomUUID();
  await ensureWorkspaceSetup(workspace, "Pood");
  const send = (title: string) =>
    importIssues(workspace, user, {
      source: "linear",
      issues: [row(1, title)],
    });
  await send("Failist");
  let running: Promise<void> | undefined;
  await db.transaction(async (tx) => {
    await tx
      .update(issue)
      .set({ title: "Oma", updatedAt: new Date() })
      .where(eq(issue.workspaceId, workspace));
    running = send("Uuesti failist");
    // Long enough for the import to reach the row this change holds.
    await new Promise((resolve) => setTimeout(resolve, 500));
  });
  await running;
  expect((await issuesOf(workspace)).map((i) => i.title)).toEqual(["Oma"]);
});
