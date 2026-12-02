import { z } from "zod/v4";

// The sheet's state lives in the URL, so the server renders it and links share it.
export const sheetSearchSchema = z.object({
  q: z.string().optional(),
  missing: z.string().optional(),
  // The branch the sheet shows and edits. Absent means main.
  branch: z.string().optional(),
  // On a branch: only keys the branch added or changed.
  changed: z.boolean().optional(),
  // Keys with a text that may be out of sync with another language.
  stale: z.boolean().optional(),
  // The key whose history panel is open.
  key: z.string().optional(),
  limit: z.number().int().optional(),
});

export type SheetSearch = z.infer<typeof sheetSearchSchema>;
