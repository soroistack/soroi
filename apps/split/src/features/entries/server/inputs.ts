import { z } from "zod/v4";
import { MAX_PHOTO_TEXT } from "~/features/entries/photo-limits";
import { MAX_PEOPLE } from "~/features/groups/server/service";
import { MAX_AMOUNT } from "~/features/money/amount";
import { SPLIT_MODES } from "~/features/money/split";

const minor = z.number().int().min(0).max(MAX_AMOUNT);
const revision = z.number().int().min(1).optional();

export const entryInput = z.object({
  groupId: z.uuid(),
  entryId: z.uuid().optional(),
  baseRevision: revision,
  kind: z.enum(["expense", "payment"]),
  title: z.string().max(200),
  amount: minor.min(1),
  day: z.iso.date(),
  note: z.string().max(2000).optional(),
  payers: z
    .array(z.object({ personId: z.uuid(), paid: minor }))
    .min(1)
    .max(MAX_PEOPLE),
  split: z.object({
    mode: z.enum(SPLIT_MODES),
    parts: z
      .array(
        z.object({
          personId: z.uuid(),
          value: z.number().min(0).max(MAX_AMOUNT),
        }),
      )
      .min(1)
      .max(MAX_PEOPLE),
  }),
});

// The receipt photo is a data URI. Sync pushes carry no photos.
export const entrySaveInput = entryInput.extend({
  id: z.uuid().optional(),
  receipt: z
    .string()
    .max(MAX_PHOTO_TEXT, "The receipt photo is bigger than 8 MB.")
    .nullable()
    .optional(),
});

export const entryRef = z.object({
  entryId: z.uuid(),
  baseRevision: revision,
});
