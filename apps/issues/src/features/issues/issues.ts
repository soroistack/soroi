import { z } from "zod/v4";

// Linear's order and numbers: 0 is "no priority", 1 is the most urgent.
export const priorities = [
  { value: 0, name: "No priority" },
  { value: 1, name: "Urgent" },
  { value: 2, name: "High" },
  { value: 3, name: "Medium" },
  { value: 4, name: "Low" },
] as const;

export type Priority = (typeof priorities)[number]["value"];

export const prioritySchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export function priorityName(value: number) {
  return priorities.find((p) => p.value === value)?.name ?? "No priority";
}

export const identifier = (teamKey: string, number: number) =>
  `${teamKey}-${number}`;

// "web-12" -> { key: "WEB", number: 12 }. Returns null for anything else.
export function parseIdentifier(ref: string) {
  const match = /^([A-Za-z][A-Za-z0-9]{0,4})-(\d{1,9})$/.exec(ref.trim());
  if (!match?.[1] || !match[2]) return null;
  return { key: match[1].toUpperCase(), number: Number(match[2]) };
}

// "WEB-12: Fix login", for commit messages and PR titles.
export const issueTitleLine = (identifier: string, title: string) =>
  `${identifier}: ${title}`;

// "Õhtune [Product] töö" -> "ohtune-product-too". Drops accents, keeps a-z and digits.
function slug(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const MAX_BRANCH_TITLE = 60;

// Linear's branch format: "<user>/<id>-<title>", e.g. "kaareloun/web-12-fix-login".
// The user part is the e-mail name. A long title is cut at a word.
export function branchName(email: string, identifier: string, title: string) {
  const owner = slug(email.split("@")[0] ?? "");
  let titlePart = slug(title);
  if (titlePart.length > MAX_BRANCH_TITLE) {
    const cut = titlePart.slice(0, MAX_BRANCH_TITLE + 1);
    const lastDash = cut.lastIndexOf("-");
    titlePart = lastDash > 0 ? cut.slice(0, lastDash) : cut.slice(0, -1);
  }
  const branch = [identifier.toLowerCase(), titlePart]
    .filter(Boolean)
    .join("-");
  return owner ? `${owner}/${branch}` : branch;
}

export const SORT_STEP = 1024;

// The sort order for a card dropped between two neighbours. Cards sort ascending.
// A new card at the top of a column gets less than the first one.
export function sortOrderBetween(
  before: number | undefined,
  after: number | undefined,
) {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return (after ?? 0) - SORT_STEP;
  if (after === undefined) return before + SORT_STEP;
  return (before + after) / 2;
}

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Give the issue a title")
  .max(240, "Use at most 240 characters");

export const descriptionSchema = z.string().max(50_000);

export const createIssueInput = z.object({
  id: z.uuid().optional(),
  teamId: z.uuid(),
  title: titleSchema,
  description: descriptionSchema.default(""),
  stateId: z.uuid().optional(),
  priority: prioritySchema.default(0),
  assigneeId: z.uuid().nullable().default(null),
  labelIds: z.array(z.uuid()).max(20).default([]),
});

export const updateIssueInput = z.object({
  id: z.uuid(),
  title: titleSchema.optional(),
  description: descriptionSchema.optional(),
  stateId: z.uuid().optional(),
  priority: prioritySchema.optional(),
  assigneeId: z.uuid().nullable().optional(),
  labelIds: z.array(z.uuid()).max(20).optional(),
});

export const moveIssueInput = z.object({
  id: z.uuid(),
  stateId: z.uuid(),
  beforeId: z.uuid().nullable(),
  afterId: z.uuid().nullable(),
});

export const commentInput = z.object({
  id: z.uuid().optional(),
  issueId: z.uuid(),
  body: z.string().trim().min(1, "Write something first").max(20_000),
});

// Filters that the board reads from the URL.
export const boardSearchSchema = z.object({
  team: z.string().optional().catch(undefined),
  mine: z.boolean().optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  // Backlog starts collapsed. true shows it.
  backlog: z.boolean().optional().catch(undefined),
  issue: z.string().optional().catch(undefined),
  // Open the new issue dialog filled in. Soroi Monitor links here from an error.
  newTitle: z.string().max(240).optional().catch(undefined),
  newText: z.string().max(2000).optional().catch(undefined),
});

export type BoardSearch = z.infer<typeof boardSearchSchema>;

// The page of one issue, like "/issue/WEB-12".
export const issuePath = (ref: string) => `/issue/${encodeURIComponent(ref)}`;

export interface BoardCard {
  id: string;
  title: string;
  assigneeId: string | null;
  labelIds: string[];
  teamId: string;
  identifier: string;
}

// Matches a card against the search box: the id ("web-12" or "12"), or every word in the title.
export function matchesQuery(
  card: Pick<BoardCard, "title" | "identifier">,
  q: string,
) {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const id = card.identifier.toLowerCase();
  if (id === query || (/^\d+$/.test(query) && id.endsWith(`-${query}`)))
    return true;
  const title = card.title.toLowerCase();
  return query.split(/\s+/).every((word) => title.includes(word));
}
