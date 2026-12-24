import type { SkippedItem } from "@soroi/ui";
import type {
  ImportedIssue,
  ImportSource,
} from "~/features/import/imported-issue";
import type { StateKind } from "~/features/workspaces/workspaces";
import { cleanHtml } from "@soroi/suite/clean-html";
import { readCsv } from "@soroi/suite/csv";
import { MAX_ISSUES } from "~/features/import/imported-issue";
import { jiraToMarkdown } from "~/features/import/jira-markup";

// One row of the file. The preview turns the names into people, teams and statuses of the workspace.
export type FileIssue = Omit<
  ImportedIssue,
  "team" | "state" | "assigneeId" | "labels"
> & {
  // The id people see there, like WEB-12.
  ref: string;
  team: { key: string; name: string };
  status: string;
  // Null when the file does not say it. The status name decides then.
  kind: StateKind | null;
  assignee: string;
  labels: string[];
};

export interface IssueFile {
  source: ImportSource;
  issues: FileIssue[];
  skipped: SkippedItem[];
  // Columns with values that Issues has no place for.
  leftOut: { name: string; count: number }[];
  unreadDates: number;
}

const REF = /^([A-Za-z][A-Za-z0-9_]*)-(\d{1,9})$/;

const JIRA_DATE =
  /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2}|\d{4})(?: (\d{1,2}):(\d{2})(?::\d{2})?(?: ([AP]M))?)?$/i;
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

/** Null for a date that cannot be read for sure, like 03/04/2026. */
export function readDate(text: string): Date | null {
  const value = text.trim();
  const jira = JIRA_DATE.exec(value);
  if (jira) {
    const [, day, monthName = "", year = "", hour, minute, half] = jira;
    const month = MONTHS.indexOf(monthName.toLowerCase());
    if (month < 0) return null;
    const hours = half
      ? (Number(hour) % 12) + (half.toUpperCase() === "PM" ? 12 : 0)
      : Number(hour ?? 0);
    const fullYear = Number(year) + (year.length === 2 ? 2000 : 0);
    return new Date(fullYear, month, Number(day), hours, Number(minute ?? 0));
  }
  if (!/^\d{4}-\d{2}-\d{2}|^[A-Z][a-z]{2} [A-Z][a-z]{2} \d/.test(value))
    return null;
  // "Tue Dec 01 2026 10:00:00 GMT+0000 (GMT)": the zone name in brackets is not part of the date.
  const time = Date.parse(value.replace(/ \([^)]*\)$/, ""));
  return Number.isNaN(time) ? null : new Date(time);
}

const PRIORITIES = new Map<string, FileIssue["priority"]>([
  ["urgent", 1],
  ["blocker", 1],
  ["critical", 1],
  ["highest", 1],
  ["high", 2],
  ["major", 2],
  ["medium", 3],
  ["low", 4],
  ["minor", 4],
  ["lowest", 4],
  ["trivial", 4],
]);

const JIRA_KINDS = new Map<string, StateKind>([
  ["to do", "unstarted"],
  ["in progress", "started"],
  ["done", "completed"],
]);

const NOT_WORK = /cancel|won'?t|duplicate|declined|rejected|obsolete/i;

const LEFT_OUT: Record<ImportSource, string[]> = {
  linear: [
    "Estimate",
    "Project",
    "Cycle Name",
    "Due Date",
    "Parent issue",
    "Initiatives",
  ],
  jira: [
    "Comment",
    "Attachment",
    "Due date",
    "Sprint",
    "Parent",
    "Parent key",
    "Fix versions",
    "Components",
    "Component/s",
    "Original estimate",
  ],
};

export function readIssueCsv(text: string): IssueFile {
  const { headers, rows } = readCsv(text);
  const names = headers.map((header) => header.toLowerCase());
  const has = (name: string) => names.includes(name.toLowerCase());
  const source: ImportSource | null =
    has("Issue key") && has("Summary")
      ? "jira"
      : has("ID") && has("Title") && has("Status")
        ? "linear"
        : null;
  if (!source)
    throw new Error(
      "This is not a CSV export of Linear or Jira. Linear needs the columns ID, Title and Status, Jira needs Issue key and Summary.",
    );
  if (rows.length > MAX_ISSUES)
    throw new Error(
      `The file has ${rows.length} issues. Import at most ${MAX_ISSUES} at once.`,
    );

  const file: IssueFile = {
    source,
    issues: [],
    skipped: [],
    leftOut: [],
    unreadDates: 0,
  };
  const leftOut = new Map<string, number>();
  const seen = new Set<string>();

  rows.forEach((cells, index) => {
    // Jira repeats a column for each label, comment and sprint.
    const all = (name: string) =>
      names.flatMap((header, at) =>
        header === name.toLowerCase() && cells[at]?.trim()
          ? [cells[at].trim()]
          : [],
      );
    const one = (name: string) => all(name)[0] ?? "";
    const date = (name: string) => {
      const value = one(name);
      const read = value ? readDate(value) : null;
      if (value && !read) file.unreadDates++;
      return read;
    };

    const ref = one(source === "jira" ? "Issue key" : "ID");
    const title = one(source === "jira" ? "Summary" : "Title");
    const name = [ref, title].filter(Boolean).join(" ") || `Row ${index + 2}`;
    const parts = REF.exec(ref);
    const [, teamKey = "", number] = parts ?? [];
    // A Linear id changes when the issue moves to another team, its UUID does not.
    // Jira sites count their ids from the same number, so the project key keeps two sites apart.
    const jiraId = one("Issue id");
    const importId =
      (source === "jira"
        ? jiraId && `${teamKey.toUpperCase()}:${jiraId}`
        : one("UUID")) || ref.toUpperCase();
    const reason = !parts
      ? "has no issue id"
      : !title
        ? "has no title"
        : seen.has(importId)
          ? "is in the file twice"
          : null;
    if (reason) {
      file.skipped.push({ name, reason });
      return;
    }
    seen.add(importId);
    for (const column of LEFT_OUT[source])
      if (one(column)) leftOut.set(column, (leftOut.get(column) ?? 0) + 1);

    const common = {
      ref,
      importId,
      number: Number(number) || null,
      title: title.replace(/\s+/g, " "),
      priority: PRIORITIES.get(one("Priority").toLowerCase()) ?? 0,
      status: one("Status"),
      assignee: one("Assignee"),
      createdAt: date("Created"),
    };
    if (source === "jira") {
      const type = one("Issue Type");
      const resolution = one("Resolution");
      const kind = JIRA_KINDS.get(one("Status Category").toLowerCase()) ?? null;
      file.issues.push({
        ...common,
        team: { key: teamKey, name: one("Project name") || teamKey },
        description: cleanHtml(jiraToMarkdown(one("Description"))),
        kind:
          kind === "completed" &&
          NOT_WORK.test(`${common.status} ${resolution}`)
            ? "canceled"
            : kind,
        labels: [
          ...(/^(sub-?)?task$/i.test(type) || !type ? [] : [type]),
          ...all("Labels").flatMap((value) => value.split(/\s+/)),
        ],
        completedAt: date("Resolved"),
      });
    } else {
      const canceledAt = date("Canceled");
      const completedAt = date("Completed");
      file.issues.push({
        ...common,
        team: { key: teamKey, name: one("Team") || teamKey },
        description: cleanHtml(one("Description")),
        kind: canceledAt
          ? "canceled"
          : completedAt
            ? "completed"
            : one("Started")
              ? "started"
              : null,
        labels: one("Labels")
          .split(",")
          .map((label) => label.trim())
          .filter(Boolean),
        completedAt: canceledAt ?? completedAt,
      });
    }
  });
  file.leftOut = [...leftOut].map(([name, count]) => ({ name, count }));
  return file;
}
