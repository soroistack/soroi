import { createFileRoute } from "@tanstack/react-router";
import { ComparePage } from "~/features/browse/components/ComparePage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/compare/$")({
  loader: async ({ context, params }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.compare.queryOptions({
          ns: params.ns,
          name: params.name,
          spec: params._splat ?? "",
        }),
      ),
    );
  },
  head: () => ({ meta: [{ title: "Compare" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <ComparePage ns={params.ns} name={params.name} spec={params._splat ?? ""} />
  );
}
