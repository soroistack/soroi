import { z } from "zod/v4";

export const MAX_PAGES = 5_000;
export const CREATE_BATCH = 200;
export const FILL_BATCH = 20;
export const TITLE_MAX = 200;

const importId = z.string().min(1).max(1_000);

export const knownPagesInput = z.object({
  importIds: z.array(importId).max(MAX_PAGES),
});

export const createPagesInput = z.object({
  pages: z
    .array(
      z.object({
        id: z.uuid(),
        importId,
        title: z.string().trim().max(TITLE_MAX),
        // When the file last changed, for its place in the list.
        modifiedAt: z.date().nullable(),
      }),
    )
    .min(1)
    .max(CREATE_BATCH),
});
