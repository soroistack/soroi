import { createFileRoute } from "@tanstack/react-router";
import { PrototypePage } from "~/features/prototypes/components/PrototypePage";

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
    meta: [{ title: `${loaderData?.title ?? "Prototype"} · Soroi Design` }],
  }),
  component: PrototypeRoute,
});

function PrototypeRoute() {
  const { prototypeId } = Route.useParams();
  return <PrototypePage key={prototypeId} prototypeId={prototypeId} />;
}
