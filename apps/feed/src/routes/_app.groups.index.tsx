import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { GroupsPage } from "~/features/groups/components/GroupsPage";

export const Route = createFileRoute("/_app/groups/")({
  validateSearch: z.object({
    new: z.boolean().optional().catch(undefined),
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.groups.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.groups.people.queryOptions(),
      ),
    ]);
  },
  head: () => ({ meta: [{ title: "Groups · Soroi Feed" }] }),
  component: GroupsPage,
});
