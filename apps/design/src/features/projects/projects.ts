import { z } from "zod/v4";

export const projectSlugSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(40)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lower-case letters, digits and dashes.",
  );

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name the project.").max(80),
  slug: projectSlugSchema,
});

export const projectSettingsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  designRules: z.string().max(20000),
});

export function slugFromName(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
