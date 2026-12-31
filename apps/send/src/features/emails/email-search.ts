import { z } from "zod/v4";
import { EMAIL_STATUSES } from "~/features/emails/email-status";

// The filter lives in the URL, so a filtered log can be linked. A wrong value counts as none.
export const emailSearchSchema = z.object({
  status: z.enum(EMAIL_STATUSES).optional().catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
});

export type EmailSearch = z.infer<typeof emailSearchSchema>;
