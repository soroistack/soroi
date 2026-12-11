import { z } from "zod/v4";

// The inbox filters live in the URL, so a link or a reload keeps them.
export const inboxSearchSchema = z.object({
  status: z.enum(["open", "closed"]).catch("open").default("open"),
  assignee: z.enum(["all", "me", "none"]).catch("all").default("all"),
  q: z.string().max(200).optional().catch(undefined),
});

export type InboxSearch = z.infer<typeof inboxSearchSchema>;
