import { z } from "zod/v4";

export const ROLES = ["none", "read", "write", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function roleAtLeast(role: Role, need: Role) {
  return ROLES.indexOf(role) >= ROLES.indexOf(need);
}

const namePattern = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

export function validRepoName(name: string) {
  return namePattern.test(name) && !name.toLowerCase().endsWith(".git");
}

export const repoMessages = {
  badName:
    "Name can use letters, digits, dots, dashes and underscores, and cannot end in .git",
  taken: "A repo with this name already exists",
  notFound: "Not found",
  forbidden: "You do not have access",
  mirrorPush:
    "This repository is a mirror. Push to the source repository instead.",
};

export const createRepoInput = z.object({
  namespace: z.string().optional(),
  name: z.string().default(""),
  description: z.string().default(""),
  isPrivate: z.boolean().default(true),
});

export type CreateRepoInput = z.input<typeof createRepoInput>;
