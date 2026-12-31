import { createFileRoute } from "@tanstack/react-router";
import { PublicGuide } from "~/features/publishing/components/PublicGuide";
import { publicHead } from "~/features/publishing/public-head";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/$slug/guides/$flowId")({
  loader: async ({ context, params }) => {
    const [site, { flow }] = await notFoundOnMissing(
      Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.public.site.queryOptions({ slug: params.slug }),
        ),
        context.queryClient.ensureQueryData(
          context.trpc.public.flow.queryOptions(params),
        ),
      ]),
    );
    return {
      title: `${flow.name} · ${site.outline.name}`,
      description: flow.about,
      path: `${params.slug}/guides/${encodeURIComponent(params.flowId)}`,
      preview: site.preview,
    };
  },
  head: ({ loaderData }) => (loaderData ? publicHead(loaderData) : {}),
  component: PublicGuide,
});
