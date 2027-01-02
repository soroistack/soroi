import { describe, expect, it } from "vitest";
import { planIssues } from "~/features/import/plan-issues";
import { readDate, readIssueCsv } from "~/features/import/read-issue-csv";

const linear = `ID,Team,Title,Description,Status,Estimate,Priority,Project,Creator,Assignee,Labels,Created,Updated,Started,Completed,Canceled,Due Date
VEL-7,Velo,"Rattaparandus, kiirtellimus","Line one
Line ""two"" <script>alert(1)</script><b>bold</b> \`<b>\`",Doing now,3,High,Spring,mari@velo.test,mari@velo.test,"Bug, Workshop",Tue Dec 01 2026 10:00:00 GMT+0000 (GMT),,Tue Dec 01 2026 11:00:00 GMT+0000 (GMT),,,
VEL-3,Velo,Old one,,Done,,No priority,,,juku@velo.test,,2026-11-01T08:00:00.000Z,,,2026-11-02T08:00:00.000Z,,2026-11-05
VEL-9,Velo,,,Todo,,,,,,,,,,,,
VEL-3,Velo,Old one again,,Done,,,,,,,,,,,,`;

const jira = `Summary,Issue key,Issue id,Issue Type,Status,Status Category,Project name,Priority,Resolution,Assignee,Created,Resolved,Description,Labels,Labels,Comment
Kett hüppab,MARKETING-12,10044,Bug,Won't Do,Done,Turundus,Highest,Won't Do,Mari Maasikas,12/Dec/26 3:45 PM,13/Dec/26 9:05 AM,"h2. Steps
# Open the *shop*
** see [docs|https://velo.test/a]
{code:js}
const a = *1*;
{code}",poed,kiire,"12/Dec/26;mari;Hi"`;

const board = {
  teams: [{ key: "WEB" }],
  states: [
    { name: "Todo", kind: "unstarted" as const },
    { name: "Done", kind: "completed" as const },
  ],
  labels: [{ name: "Bug" }],
  members: [
    { id: "mari", name: "Mari Maasikas", email: "mari@velo.test" },
    { id: "jaan", name: "Jaan", email: "jaan@velo.test" },
  ],
};
const nothing = { issues: [], startedTeams: [] };

describe("a Linear export", () => {
  it("becomes issues, new statuses and a list of what stays behind", () => {
    const file = readIssueCsv(linear);
    const plan = planIssues(file, board, nothing);
    expect(plan.issues.map((i) => i.number)).toEqual([3, 7]);
    expect(plan.issues[1]).toMatchObject({
      importId: "VEL-7",
      team: { key: "VEL", name: "Velo" },
      title: "Rattaparandus, kiirtellimus",
      description: 'Line one\nLine "two" bold `<b>`',
      state: { name: "Doing now", kind: "started" },
      priority: 2,
      assigneeId: "mari",
      labels: ["Bug", "Workshop"],
      createdAt: new Date("2026-12-01T10:00:00Z"),
    });
    expect(plan.issues[0]).toMatchObject({
      state: { name: "Done", kind: "completed" },
      assigneeId: null,
      completedAt: new Date("2026-11-02T08:00:00Z"),
    });
    expect(plan.skipped).toEqual([
      { name: "VEL-9", reason: "has no title" },
      { name: "VEL-3 Old one again", reason: "is in the file twice" },
    ]);
    expect(plan.notes).toEqual([
      "New teams: VEL.",
      "New statuses: Doing now.",
      "New labels: Workshop.",
      "Not in this workspace, so their issues come without an assignee: juku@velo.test.",
      "Stays in Linear: estimate (1 issue), project (1 issue), due date (1 issue).",
    ]);
  });

  it("updates known issues and leaves the ones changed here alone", () => {
    const plan = planIssues(readIssueCsv(linear), board, {
      issues: [
        { importId: "VEL-3", edited: false },
        { importId: "VEL-7", edited: true },
      ],
      startedTeams: ["VEL"],
    });
    expect(plan).toMatchObject({ created: 0, updated: 1 });
    expect(plan.skipped.at(-1)?.name).toBe("VEL-7 Rattaparandus, kiirtellimus");
  });
});

describe("a Jira export", () => {
  it("reads repeated columns, wiki markup and a closed status", () => {
    const [issue] = planIssues(readIssueCsv(jira), board, nothing).issues;
    expect(issue).toMatchObject({
      importId: "MARKETING:10044",
      team: { key: "MARKE", name: "Turundus" },
      number: 12,
      state: { name: "Won't Do", kind: "canceled" },
      priority: 1,
      assigneeId: "mari",
      labels: ["Bug", "poed", "kiire"],
      createdAt: new Date(2026, 11, 12, 15, 45),
      description:
        "## Steps\n1. Open the **shop**\n   - see [docs](https://velo.test/a)\n```js\nconst a = *1*;\n```",
    });
  });
});

it("keeps issues of two Jira sites apart, because every site counts its ids from the same number", () => {
  const idOf = (key: string) =>
    readIssueCsv(`Summary,Issue key,Issue id\nKett,${key}-1,10001`).issues[0]
      ?.importId;
  expect(idOf("SHOP")).not.toBe(idOf("LADU"));
});

it("refuses other CSV files and does not guess dates", () => {
  expect(() => readIssueCsv("name,url\na,b")).toThrow("not a CSV export");
  // Without the check the rows after a lost quote become the text of one issue.
  for (const rows of [
    'VEL-1,"One,Todo\nVEL-2,Two,Done',
    'VEL-1,"One,Todo\nVEL-2,"Two",Done',
  ])
    expect(() => readIssueCsv(`ID,Title,Status\n${rows}`)).toThrow("row 2");
  expect(readIssueCsv("ID,Title,Status\nVEL-1,O\0ne,Todo").issues).toHaveLength(
    1,
  );
  expect(readDate("03/04/2026")).toBeNull();
});
