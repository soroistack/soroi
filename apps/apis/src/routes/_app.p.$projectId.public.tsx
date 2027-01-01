import { createFileRoute } from "@tanstack/react-router";
import { PublicPageSettings } from "~/features/publishing/components/PublicPageSettings";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$projectId/public")({
  loader: async ({ context, params }) => {
    await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.publishing.state.queryOptions({ id: params.projectId }),
      ),
    );
  },
  head: () => ({ meta: [{ title: "Public page · Soroi APIs" }] }),
  component: PublicPageSettings,
});
