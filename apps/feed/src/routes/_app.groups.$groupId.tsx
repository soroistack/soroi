import { createFileRoute } from "@tanstack/react-router";
import { GroupPage } from "~/features/groups/components/GroupPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/groups/$groupId")({
  loader: async ({ context, params }) => {
    const [group] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.groups.get.queryOptions({ groupId: params.groupId }),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.groups.people.queryOptions(),
      ),
    ]);
    return { name: group.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData ? `${loaderData.name} · Soroi Feed` : "Soroi Feed",
      },
    ],
  }),
  component: GroupPage,
});
