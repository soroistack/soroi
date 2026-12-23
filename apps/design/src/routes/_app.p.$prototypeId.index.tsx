import { createFileRoute } from "@tanstack/react-router";
import { BoardPage } from "~/features/board/components/BoardPage";

export const Route = createFileRoute("/_app/p/$prototypeId/")({
  loader: async ({ context, params }) => {
    const prototype = await context.queryClient.ensureQueryData(
      context.trpc.prototypes.get.queryOptions({
        prototypeId: params.prototypeId,
      }),
    );
    return { title: prototype.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Board"} · Soroi Design` }],
  }),
  component: PrototypeRoute,
});

function PrototypeRoute() {
  const { prototypeId } = Route.useParams();
  return <BoardPage key={prototypeId} prototypeId={prototypeId} />;
}
