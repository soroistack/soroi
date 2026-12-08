import { createFileRoute } from "@tanstack/react-router";
import { JoinPage } from "~/features/groups/components/JoinPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/join/$token")({
  loader: async ({ context, params }) => {
    const invite = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.groups.invite.queryOptions({ token: params.token }),
      ),
    );
    return { name: invite.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Join ${loaderData.name} · Soroi Feed`
          : "Soroi Feed",
      },
    ],
  }),
  component: JoinPage,
});
