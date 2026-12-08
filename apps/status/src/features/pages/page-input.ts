import { z } from "zod/v4";
import { slugProblem } from "~/features/pages/slug";

export const pageInput = z.object({
  title: z.string().trim().min(1, "Give the page a title.").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((value, ctx) => {
      const problem = slugProblem(value);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  published: z.boolean().default(false),
});

export type PageInput = z.input<typeof pageInput>;

export const pageMonitorsInput = z
  .array(
    z.object({
      monitorId: z.uuid(),
      label: z
        .string()
        .trim()
        .max(80)
        .nullable()
        .default(null)
        .transform((value) => value || null),
    }),
  )
  .max(100);

export type PageMonitorsInput = z.input<typeof pageMonitorsInput>;
