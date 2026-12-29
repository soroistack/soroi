import { z } from "zod/v4";

export const itemInput = z.object({ itemId: z.uuid() });

export const approveInput = itemInput.extend({
  text: z.string().trim().min(1, "Write the text first.").max(10_000),
});

export const dailyAtSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Write the time like 09:00.")
  .nullable();
