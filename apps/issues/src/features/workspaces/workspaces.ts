import { z } from "zod/v4";

export const stateKinds = [
  "triage",
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled",
] as const;
export type StateKind = (typeof stateKinds)[number];

export const stateKindLabels: Record<StateKind, string> = {
  triage: "Triage",
  backlog: "Backlog",
  unstarted: "Unstarted",
  started: "Started",
  completed: "Completed",
  canceled: "Canceled",
};

// Statuses stay grouped by kind on the board: triage first, canceled last.
export function orderStates<T extends { kind: StateKind; position: number }>(
  states: T[],
) {
  return [...states].sort(
    (a, b) =>
      stateKinds.indexOf(a.kind) - stateKinds.indexOf(b.kind) ||
      a.position - b.position,
  );
}

// Swaps a status with its neighbour in the same kind. Returns all ids in their new order.
export function moveStateOrder<
  T extends { id: string; kind: StateKind; position: number },
>(states: T[], id: string, direction: "up" | "down") {
  const ordered = orderStates(states);
  const from = ordered.findIndex((s) => s.id === id);
  const to = from + (direction === "up" ? -1 : 1);
  const moved = ordered[from];
  const other = ordered[to];
  if (moved && other && other.kind === moved.kind) {
    ordered[from] = other;
    ordered[to] = moved;
  }
  return ordered.map((s) => s.id);
}

// Tones map to color tokens in styles.css (--tone-*). States and labels pick one.
export const toneNames = [
  "gray",
  "banana",
  "sky",
  "leaf",
  "berry",
  "violet",
  "orange",
  "teal",
] as const;
export type Tone = (typeof toneNames)[number];

export const roles = ["owner", "admin", "member"] as const;
export type Role = (typeof roles)[number];

export const canManage = (role: Role) => role !== "member";

// No Triage here: the first feedback of a user adds it (triageStateId).
export const defaultStates: { name: string; kind: StateKind; tone: Tone }[] = [
  { name: "Backlog", kind: "backlog", tone: "gray" },
  { name: "Todo", kind: "unstarted", tone: "gray" },
  { name: "In Progress", kind: "started", tone: "banana" },
  { name: "In Review", kind: "started", tone: "sky" },
  { name: "Done", kind: "completed", tone: "leaf" },
  { name: "Canceled", kind: "canceled", tone: "gray" },
];

export const defaultLabels: { name: string; tone: Tone }[] = [
  { name: "Bug", tone: "berry" },
  { name: "Feature", tone: "violet" },
  { name: "Improvement", tone: "sky" },
];

export const TEAM_KEY_MAX = 5;

// "Web shop" -> "WEB", "Acme platform" -> "AP". The key prefixes every issue id, like WEB-12.
export function teamKeyFromName(name: string) {
  const words = name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "KB";
  const key =
    words.length === 1
      ? (words[0] ?? "").slice(0, 3)
      : words.map((w) => w.charAt(0)).join("");
  return key.toUpperCase().slice(0, TEAM_KEY_MAX) || "KB";
}

export const teamKeySchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(
    z
      .string()
      .regex(
        /^[A-Z][A-Z0-9]{0,4}$/,
        "Use 1 to 5 letters or digits, starting with a letter",
      ),
  );

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(60, "Use at most 60 characters");

export const createTeamInput = z.object({
  name: nameSchema,
  key: teamKeySchema,
});

const stateName = z.string().trim().min(1, "Enter a name").max(32);

export const createStateInput = z.object({
  name: stateName,
  kind: z.enum(stateKinds),
  tone: z.enum(toneNames),
});

export const updateStateInput = z.object({
  id: z.uuid(),
  name: stateName,
  tone: z.enum(toneNames),
});

export const LABEL_NAME_MAX = 32;

export const labelInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(LABEL_NAME_MAX),
  tone: z.enum(toneNames),
});

// The name a typed search would create, or null when a label already has it in any letter case.
export function newLabelName(query: string, labels: { name: string }[]) {
  const name = query.trim();
  const taken = labels.some((l) => l.name.toLowerCase() === name.toLowerCase());
  return name && !taken ? name : null;
}

// The first tone that no label uses yet, so labels made in the picker look different.
export const freeTone = (labels: { tone: Tone }[]) =>
  toneNames.find((tone) => !labels.some((l) => l.tone === tone)) ?? "gray";
