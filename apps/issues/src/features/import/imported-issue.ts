import { z } from "zod/v4";
import {
  descriptionSchema,
  prioritySchema,
  titleSchema,
} from "~/features/issues/issues";
import {
  LABEL_NAME_MAX,
  nameSchema,
  stateKinds,
  teamKeySchema,
} from "~/features/workspaces/workspaces";

export const importSources = ["linear", "jira"] as const;
export type ImportSource = (typeof importSources)[number];

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_ISSUES = 10_000;
export const BATCH_SIZE = 100;
export const STATE_NAME_MAX = 32;
export const MAX_LABELS = 20;

const importId = z.string().min(1).max(200);

export const importedIssueSchema = z.object({
  importId,
  team: z.object({ key: teamKeySchema, name: nameSchema }),
  number: z.number().int().min(1).max(999_999_999).nullable(),
  title: titleSchema,
  description: descriptionSchema,
  state: z.object({
    name: z.string().trim().min(1).max(STATE_NAME_MAX),
    kind: z.enum(stateKinds),
  }),
  priority: prioritySchema,
  assigneeId: z.uuid().nullable(),
  labels: z.array(z.string().trim().min(1).max(LABEL_NAME_MAX)).max(MAX_LABELS),
  createdAt: z.date().nullable(),
  completedAt: z.date().nullable(),
});
export type ImportedIssue = z.infer<typeof importedIssueSchema>;

export const knownIssuesInput = z.object({
  source: z.enum(importSources),
  importIds: z.array(importId).max(MAX_ISSUES),
});

export const importIssuesInput = z.object({
  source: z.enum(importSources),
  issues: z.array(importedIssueSchema).min(1).max(BATCH_SIZE),
});
