import { createFileRoute } from "@tanstack/react-router";
import { GroupPage } from "~/features/groups/components/GroupPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/g/$groupId")({
  loader: async ({ context, params }) => {
    const [group] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.entries.group.queryOptions({ groupId: params.groupId }),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.groups.members.queryOptions(),
      ),
    ]);
    return { name: group.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData ? `${loaderData.name} · Soroi Split` : "Soroi Split",
      },
    ],
  }),
  component: GroupPage,
});
