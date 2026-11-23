import { z } from "zod/v4";

export const HETZNER_PROJECT_PURPOSES = [
  "workspaces",
  "backups",
  "operator",
] as const;

export type HetznerProjectPurpose = (typeof HETZNER_PROJECT_PURPOSES)[number];

// Holds the servers people bring themselves. It has no token and no cloud API, and the
// operator never adds it: Dokkr makes it on the first own server.
export const OWN_SERVERS_PURPOSE = "own-servers";
export const PROJECT_ROW_PURPOSES = [
  ...HETZNER_PROJECT_PURPOSES,
  OWN_SERVERS_PURPOSE,
] as const;

export const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(64, "Use at most 64 characters.");

export const maxWorkspacesSchema = z
  .int("Enter a whole number.")
  .min(1, "Allow at least 1 workspace.")
  .max(10_000, "Allow at most 10000 workspaces.");

// Hetzner project API tokens are 64 characters. The bounds only catch paste mistakes.
export const projectTokenSchema = z
  .string()
  .trim()
  .min(32, "This does not look like a Hetzner API token.")
  .max(256, "This does not look like a Hetzner API token.");

export const addProjectSchema = z.object({
  name: projectNameSchema,
  purpose: z.enum(HETZNER_PROJECT_PURPOSES),
  maxWorkspaces: maxWorkspacesSchema,
  acceptsWorkspaces: z.boolean(),
  token: projectTokenSchema,
});

export const updateProjectSchema = z.object({
  projectId: z.uuid(),
  name: projectNameSchema,
  maxWorkspaces: maxWorkspacesSchema,
  acceptsWorkspaces: z.boolean(),
});

export const replaceProjectTokenSchema = z.object({
  projectId: z.uuid(),
  token: projectTokenSchema,
});

export type AddProjectInput = z.infer<typeof addProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ReplaceProjectTokenInput = z.infer<
  typeof replaceProjectTokenSchema
>;
