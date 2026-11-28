import { z } from "zod/v4";

export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "Write a comment.")
  .max(4000, "Keep a comment under 4000 characters.");
