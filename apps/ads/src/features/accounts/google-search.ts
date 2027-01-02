import { z } from "zod/v4";

export const googleResultText = {
  off: "This Soroi has no Google sign-in set up, so Google Ads cannot be connected.",
  denied: "Google Ads was not connected, because the sign-in was cancelled.",
  expired: "The Google sign-in took too long. Connect Google Ads again.",
  missing:
    "Google gave no access to your ads. Connect again and leave the box for Google Ads ticked.",
  failed: "The Google sign-in did not work. Try again.",
};

export type GoogleResult = keyof typeof googleResultText;

export const googleSearch = z.object({
  login: z.uuid().optional().catch(undefined),
  google: z
    .enum(Object.keys(googleResultText) as GoogleResult[])
    .optional()
    .catch(undefined),
});
