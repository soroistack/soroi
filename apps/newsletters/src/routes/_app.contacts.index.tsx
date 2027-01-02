import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ContactsPage } from "~/features/contacts/components/ContactsPage";
import { CONTACT_STATUSES } from "~/features/contacts/contact-status";

const searchSchema = z.object({
  query: z.string().max(200).optional().catch(undefined),
  tag: z.string().max(40).optional().catch(undefined),
  status: z.enum(CONTACT_STATUSES).optional().catch(undefined),
  offset: z.number().int().min(0).default(0).catch(0),
});

export const Route = createFileRoute("/_app/contacts/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context: { queryClient, trpc }, deps }) =>
    Promise.all([
      queryClient.ensureQueryData(trpc.contacts.list.queryOptions(deps)),
      queryClient.ensureQueryData(trpc.contacts.tags.queryOptions()),
    ]),
  head: () => ({ meta: [{ title: "Contacts · Soroi Newsletters" }] }),
  component: ContactsPage,
});
