import { z } from "zod/v4";

export const itemInput = z.object({ itemId: z.uuid() });

export const approveInput = itemInput.extend({
  text: z.string().trim().min(1, "Write the text first.").max(10_000),
});

export const dailyAtSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Write the time like 09:00.")
  .nullable();

const MAX_PICTURE = 12_000_000;

export const queuePostInput = z.object({
  postId: z.uuid(),
  // PNG files in base64. An item names its picture by the place in this list.
  pictures: z.array(z.base64().max(MAX_PICTURE)).min(1).max(5),
  items: z
    .array(
      z.object({
        profileId: z.uuid(),
        text: z.string().trim().min(1, "Write the text first.").max(5_000),
        picture: z.int().min(0).max(4),
      }),
    )
    .min(1, "Pick an account first.")
    .max(20),
});
