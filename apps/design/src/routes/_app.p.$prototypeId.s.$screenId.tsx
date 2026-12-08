import { createFileRoute } from "@tanstack/react-router";
import { ScreenPage } from "~/features/board/components/ScreenPage";

export const Route = createFileRoute("/_app/p/$prototypeId/s/$screenId")({
  loader: async ({ context, params }) => {
    const board = await context.queryClient.ensureQueryData(
      context.trpc.prototypes.get.queryOptions({
        prototypeId: params.prototypeId,
      }),
    );
    const screen = board.screens.find((item) => item.id === params.screenId);
    return { title: `${screen?.name ?? "Screen"} · ${board.title}` };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Screen"} · Soroi Design` }],
  }),
  component: ScreenRoute,
});

function ScreenRoute() {
  const { prototypeId, screenId } = Route.useParams();
  return <ScreenPage prototypeId={prototypeId} screenId={screenId} />;
}
