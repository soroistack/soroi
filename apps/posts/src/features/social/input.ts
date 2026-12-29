import { z } from "zod/v4";
import { SOCIAL_NETWORKS } from "~/features/social/network";

export const itemInput = z.object({ itemId: z.uuid() });

export const approveInput = itemInput.extend({
  text: z.string().trim().min(1, "Write the text first.").max(10_000),
});

export const dailyAtSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Write the time like 09:00.")
  .nullable();

export const brandInput = z.object({ brandId: z.uuid() });

export const brandNameInput = z.object({
  name: z.string().trim().min(1, "Write the brand's name.").max(60),
});

export const accountInput = brandInput.extend({
  network: z.enum(SOCIAL_NETWORKS),
  // The networks take names in any case, and the desktop app compares them with the signed-in account.
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value) => value.replace(/^(@|u\/)/, ""))
    .pipe(
      z
        .string()
        .regex(
          /^[\p{L}\p{N}._-]{1,80}$/u,
          "Write only the account's name, like in its address.",
        ),
    ),
});
