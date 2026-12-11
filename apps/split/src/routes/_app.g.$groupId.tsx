import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { activityQuery } from "~/features/activity/components/activity-query";
import { GroupPage } from "~/features/groups/components/GroupPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/g/$groupId")({
  validateSearch: z.object({
    view: z.enum(["activity"]).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ view: search.view }),
  loader: async ({ context, params, deps }) => {
    const [group] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.entries.group.queryOptions({ groupId: params.groupId }),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.groups.members.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.payments.mine.queryOptions(),
      ),
      deps.view === "activity"
        ? context.queryClient.ensureInfiniteQueryData(
            activityQuery(context.trpc, params.groupId),
          )
        : null,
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
