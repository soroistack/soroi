import { z } from "zod/v4";

export const stateKinds = [
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled",
] as const;
export type StateKind = (typeof stateKinds)[number];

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

export const labelInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(32),
  tone: z.enum(toneNames),
});
