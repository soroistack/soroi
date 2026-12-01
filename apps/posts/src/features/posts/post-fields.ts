import { z } from "zod/v4";

export const postFieldsSchema = z.object({
  title: z.string().trim().min(1, "Name the post.").max(120),
  brand: z.string().trim().max(60),
  brief: z.string().trim().max(4000),
  link: z
    .string()
    .trim()
    .max(2000)
    .refine(
      (value) => value === "" || /^https?:\/\/\S+\.\S+/.test(value),
      "Use a full link, like https://example.com.",
    ),
  // The design language. Null renders each design as it is.
  languageId: z.uuid().nullable().default(null),
});

export type PostFieldsInput = z.infer<typeof postFieldsSchema>;
