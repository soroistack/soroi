import { createFileRoute, redirect } from "@tanstack/react-router";
import { BlobPage } from "~/features/browse/components/BlobPage";
import { segmentsOf } from "~/features/browse/repo-section";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/blob/$")({
  loader: async ({ context, params }) => {
    const input = {
      ns: params.ns,
      name: params.name,
      segments: segmentsOf(params._splat),
    };
    const blob = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.blob.queryOptions(input),
      ),
    );
    if (blob.kind === "redirect") throw redirect({ href: blob.href });
    // The ⌘K palette reads these: the ref and file for the branch switch, the lines for ":42".
    return {
      ref: blob.ref,
      path: blob.path,
      lines: blob.blob.lines?.length ?? 0,
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <BlobPage
      ns={params.ns}
      name={params.name}
      segments={segmentsOf(params._splat)}
    />
  );
}
