import { createFileRoute } from "@tanstack/react-router";
import { BlamePage } from "~/features/browse/components/BlamePage";
import { segmentsOf } from "~/features/browse/repo-section";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/blame/$")({
  loader: async ({ context, params }) => {
    const input = {
      ns: params.ns,
      name: params.name,
      segments: segmentsOf(params._splat),
    };
    const blame = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.blame.queryOptions(input),
      ),
    );
    return { ref: blame.ref };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <BlamePage
      ns={params.ns}
      name={params.name}
      segments={segmentsOf(params._splat)}
    />
  );
}
