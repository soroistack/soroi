import { z } from "zod/v4";
import { CONTACT_STATUSES } from "~/features/contacts/contact-status";
import { countAudience } from "~/features/contacts/server/audience";
import { importContacts } from "~/features/contacts/server/import";
import {
  addContact,
  listContacts,
  listTags,
  removeContact,
  updateContact,
} from "~/features/contacts/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const tags = z.array(z.string().min(1).max(40)).max(50);
const name = z.string().max(200);
const consentSource = z.string().max(300);

export const contactsRouter = createTRPCRouter({
  list: memberProcedure
    .input(
      z.object({
        query: z.string().max(200).optional(),
        tag: z.string().max(40).optional(),
        status: z.enum(CONTACT_STATUSES).optional(),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(({ ctx, input }) => listContacts(ctx.db, ctx.actor, input)),
  tags: memberProcedure.query(({ ctx }) => listTags(ctx.db, ctx.actor)),
  audience: memberProcedure
    .input(z.object({ tags }))
    .query(({ ctx, input }) =>
      countAudience(ctx.db, ctx.actor.workspaceId, input.tags),
    ),
  add: memberProcedure
    .input(
      z.object({ address: z.string().max(320), name, tags, consentSource }),
    )
    .mutation(({ ctx, input }) => addContact(ctx.db, ctx.actor, input)),
  update: memberProcedure
    .input(z.object({ id: z.uuid(), name, tags, consentSource }))
    .mutation(({ ctx, input }) => updateContact(ctx.db, ctx.actor, input)),
  remove: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => removeContact(ctx.db, ctx.actor, input.id)),
  import: memberProcedure
    .input(
      z.object({
        rows: z
          .array(
            z.object({
              address: z.string().max(500),
              name,
              tags,
              consentAt: z.date().nullable(),
            }),
          )
          .max(2_000),
        consentSource,
      }),
    )
    .mutation(({ ctx, input }) => importContacts(ctx.db, ctx.actor, input)),
});
