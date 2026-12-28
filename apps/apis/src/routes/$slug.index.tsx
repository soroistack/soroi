import { createFileRoute } from "@tanstack/react-router";
import { PublicOverview } from "~/features/publishing/components/PublicOverview";
import { publicHead } from "~/features/publishing/public-head";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/$slug/")({
  loader: async ({ context, params }) => {
    const { outline, preview } = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.public.site.queryOptions({ slug: params.slug }),
      ),
    );
    return {
      title: outline.name,
      description: outline.about,
      path: params.slug,
      preview,
    };
  },
  head: ({ loaderData }) => (loaderData ? publicHead(loaderData) : {}),
  component: PublicOverview,
});
