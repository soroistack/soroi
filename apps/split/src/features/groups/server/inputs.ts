import { z } from "zod/v4";
import { MAX_PEOPLE } from "~/features/groups/server/service";
import { CURRENCIES } from "~/features/money/amount";

export const currency = z.enum(CURRENCIES);

export const personInput = z.object({
  name: z.string().trim().min(1, "Give the person a name.").max(80),
  userId: z.uuid().nullish(),
});

export const groupRef = z.object({ groupId: z.uuid() });
export const personRef = z.object({ personId: z.uuid() });

export const groupCreateInput = z.object({
  id: z.uuid().optional(),
  name: z.string().max(120),
  currency,
  people: z.array(personInput).max(MAX_PEOPLE),
});

export const groupUpdateInput = groupRef.extend({
  name: z.string().max(120).optional(),
  currency: currency.optional(),
});

export const personAddInput = groupRef.extend({
  ...personInput.shape,
  id: z.uuid().optional(),
});

export const personUpdateInput = personRef.extend({
  name: personInput.shape.name.optional(),
  userId: z.uuid().nullish(),
});

export const personInviteInput = groupRef.extend({
  email: z.email("Enter a valid e-mail address.").max(254),
  name: z.string().trim().max(80).nullish(),
});
