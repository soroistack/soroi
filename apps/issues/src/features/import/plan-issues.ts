import type { ImportedIssue } from "~/features/import/imported-issue";
import type { FileIssue, IssueFile } from "~/features/import/read-issue-csv";
import type { StateKind } from "~/features/workspaces/workspaces";
import { plural } from "@soroi/ui";
import { MAX_LABELS, STATE_NAME_MAX } from "~/features/import/imported-issue";
import { LABEL_NAME_MAX, TEAM_KEY_MAX } from "~/features/workspaces/workspaces";

export interface KnownIssues {
  // Imported before. `edited` ones changed in Issues after that, and an import leaves them alone.
  issues: { importId: string; edited: boolean }[];
  // Teams that already gave out issue numbers.
  startedTeams: string[];
}

interface Board {
  teams: { key: string }[];
  states: { name: string; kind: StateKind }[];
  labels: { name: string }[];
  members: { id: string; name: string | null; email: string }[];
}

const MAX_TITLE = 240;
const MAX_DESCRIPTION = 50_000;

// Keys there can be longer than here: MARKETING becomes MARKE, and a second key like it MARK2.
function shortKeys(keys: string[]) {
  const short = new Map<string, string>();
  const taken = new Set<string>();
  for (const key of keys) {
    const base = key
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, TEAM_KEY_MAX);
    let free = base;
    for (let n = 2; taken.has(free); n++)
      free = `${base.slice(0, TEAM_KEY_MAX - String(n).length)}${n}`;
    taken.add(free);
    short.set(key, free);
  }
  return short;
}

function kindFromName(name: string): StateKind {
  if (/backlog|triage|icebox|someday/i.test(name)) return "backlog";
  if (/cancel|duplicate|won'?t|declined|rejected/i.test(name))
    return "canceled";
  if (/done|complete|closed|released|resolved/i.test(name)) return "completed";
  if (/progress|review|doing|testing|started|qa/i.test(name)) return "started";
  return "unstarted";
}

const sameName = (name: string) => name.trim().toLowerCase();

// "To Do" in Jira is "Todo" here.
const sameState = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || name;

const listed = (names: string[]) =>
  names.length > 8
    ? `${names.slice(0, 8).join(", ")} and ${names.length - 8} more`
    : names.join(", ");

/** What to send and what to tell the person first. Writes nothing. */
export function planIssues(file: IssueFile, board: Board, known: KnownIssues) {
  const from = file.source === "jira" ? "Jira" : "Linear";
  const before = new Map(known.issues.map((row) => [row.importId, row.edited]));
  const keys = shortKeys([...new Set(file.issues.map((i) => i.team.key))]);
  const states = new Map(board.states.map((s) => [sameState(s.name), s]));
  const labels = new Map(board.labels.map((l) => [sameName(l.name), l.name]));
  const newStates: string[] = [];
  const newLabels: string[] = [];
  const nobody = new Set<string>();
  let shortened = 0;
  let created = 0;

  function memberOf(assignee: string) {
    if (!assignee) return null;
    const found = board.members.filter(
      (m) =>
        sameName(m.email) === sameName(assignee) ||
        (m.name && sameName(m.name) === sameName(assignee)),
    );
    // Two people with one name: nobody gets the issue.
    if (found.length === 1) return found[0]?.id ?? null;
    nobody.add(assignee);
    return null;
  }

  function stateOf(issue: FileIssue) {
    const name = issue.status.slice(0, STATE_NAME_MAX).trim() || "Todo";
    const found = states.get(sameState(name));
    if (found) return { name: found.name, kind: found.kind };
    const state = { name, kind: issue.kind ?? kindFromName(name) };
    states.set(sameState(name), state);
    newStates.push(name);
    return state;
  }

  function labelsOf(issue: FileIssue) {
    const names = issue.labels.map((label) => {
      const name = label.slice(0, LABEL_NAME_MAX).trim();
      const found = labels.get(sameName(name));
      if (found) return found;
      labels.set(sameName(name), name);
      newLabels.push(name);
      return name;
    });
    return [...new Set(names)].slice(0, MAX_LABELS);
  }

  const kept: FileIssue[] = [];
  const issues: ImportedIssue[] = [];
  // Lowest number first, so a new team keeps the numbers of the file.
  for (const row of [...file.issues].sort(
    (a, b) => (a.number ?? 0) - (b.number ?? 0),
  )) {
    if (before.get(row.importId)) {
      kept.push(row);
      continue;
    }
    if (!before.has(row.importId)) created++;
    const long = row.title.length > MAX_TITLE;
    const text = long ? `${row.title}\n\n${row.description}` : row.description;
    if (long || text.length > MAX_DESCRIPTION) shortened++;
    issues.push({
      importId: row.importId,
      team: {
        key: keys.get(row.team.key) ?? "",
        name: row.team.name.slice(0, 60).trim(),
      },
      number: row.number,
      title: row.title.slice(0, MAX_TITLE).trim(),
      description: text.slice(0, MAX_DESCRIPTION),
      state: stateOf(row),
      priority: row.priority,
      assigneeId: memberOf(row.assignee),
      labels: labelsOf(row),
      createdAt: row.createdAt,
      completedAt: row.completedAt,
    });
  }

  const teamKeys = [...new Set(issues.map((issue) => issue.team.key))];
  const newTeams = teamKeys.filter(
    (key) => !board.teams.some((team) => team.key === key),
  );
  const started = teamKeys.filter((key) => known.startedTeams.includes(key));
  const cut = [...keys].filter(([key, short]) => key.toUpperCase() !== short);

  const notes: string[] = [];
  if (newTeams.length > 0) notes.push(`New teams: ${listed(newTeams)}.`);
  if (newStates.length > 0) notes.push(`New statuses: ${listed(newStates)}.`);
  if (newLabels.length > 0) notes.push(`New labels: ${listed(newLabels)}.`);
  if (cut.length > 0)
    notes.push(
      `Team keys here have at most ${TEAM_KEY_MAX} letters: ${listed(cut.map(([key, short]) => `${key} becomes ${short}`))}.`,
    );
  if (started.length > 0 && created > 0)
    notes.push(
      `${listed(started)} already has issues here, so new ones can get other numbers than in ${from}.`,
    );
  if (nobody.size > 0)
    notes.push(
      `Not in this workspace, so their issues come without an assignee: ${listed([...nobody])}.`,
    );
  if (file.leftOut.length > 0)
    notes.push(
      `Stays in ${from}: ${file.leftOut.map((c) => `${c.name.toLowerCase()} (${plural(c.count, "issue")})`).join(", ")}.`,
    );
  if (shortened > 0)
    notes.push(
      `${plural(shortened, "issue")} too long for Issues. A long title goes on in the description, a long description is cut.`,
    );
  if (file.unreadDates > 0)
    notes.push(
      `${plural(file.unreadDates, "date")} could not be read. Those issues get the date of the import.`,
    );

  return {
    issues,
    created,
    updated: issues.length - created,
    notes,
    skipped: [
      ...file.skipped,
      ...kept.map((row) => ({
        name: `${row.ref} ${row.title}`,
        reason: "changed here after the last import, so it stays as it is",
      })),
    ],
  };
}
