import { z } from "zod/v4";

// What the stack map has selected. It lives in the Home URL (`?focus=…&app=…`), so the server
// renders the detail card and a link can share it.
export const stackSelectionSchema = z.object({
  focus: z.string().max(64).optional().catch(undefined),
  app: z.string().max(64).optional().catch(undefined),
});

export type StackSelection = z.infer<typeof stackSelectionSchema>;
