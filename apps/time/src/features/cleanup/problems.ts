// What the clean-up list looks for. Shared by the server, the page and the MCP tool.
export const PROBLEM_KINDS = ["overlap", "long", "noProject", "short"] as const;

export type ProblemKind = (typeof PROBLEM_KINDS)[number];

// Longer than this is a timer that ran all night.
export const LONG_ENTRY_MS = 10 * 3600_000;
// Shorter than this is a click by mistake.
export const SHORT_ENTRY_MS = 60_000;

export const problemLabels: Record<ProblemKind, string> = {
  overlap: "Overlaps another entry",
  long: "Over 10 hours",
  noProject: "No project",
  short: "Under a minute",
};

export type ProblemEntry = {
  id: string;
  userId: string;
  projectId: string | null;
  description: string;
  startedAt: Date;
  endedAt: Date | null;
};

// Finds the problems of each entry. Entries are compared only with entries of the same person.
export function findProblems(entries: ProblemEntry[], now: Date) {
  const result = new Map<
    string,
    { kinds: ProblemKind[]; overlapsWith: string[] }
  >();
  const add = (id: string, kind: ProblemKind, other?: string) => {
    const item = result.get(id) ?? { kinds: [], overlapsWith: [] };
    if (!item.kinds.includes(kind)) item.kinds.push(kind);
    if (other && !item.overlapsWith.includes(other)) {
      item.overlapsWith.push(other);
    }
    result.set(id, item);
  };
  const end = (item: ProblemEntry) => (item.endedAt ?? now).getTime();
  const byPerson = new Map<string, ProblemEntry[]>();
  for (const item of entries) {
    const length = end(item) - item.startedAt.getTime();
    if (length > LONG_ENTRY_MS) add(item.id, "long");
    if (item.endedAt && length < SHORT_ENTRY_MS) add(item.id, "short");
    if (!item.projectId) add(item.id, "noProject");
    const list = byPerson.get(item.userId) ?? [];
    list.push(item);
    byPerson.set(item.userId, list);
  }
  for (const list of byPerson.values()) {
    list.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (b.startedAt.getTime() >= end(a)) break;
        add(a.id, "overlap", b.id);
        add(b.id, "overlap", a.id);
      }
    }
  }
  return result;
}
