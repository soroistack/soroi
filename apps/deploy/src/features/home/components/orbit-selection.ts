import { z } from "zod/v4";

// What the orbit map has selected. It lives in the Home URL (`?focus=…&app=…`), so the server
// renders the detail card and a link can share it.
export const orbitSelectionSchema = z.object({
  focus: z.string().max(64).optional().catch(undefined),
  app: z.string().max(64).optional().catch(undefined),
});

export type OrbitSelection = z.infer<typeof orbitSelectionSchema>;
