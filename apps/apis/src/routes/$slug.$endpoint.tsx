import { createFileRoute } from "@tanstack/react-router";
import { endpointKey } from "~/features/api-doc/api-doc";
import { PublicEndpoint } from "~/features/publishing/components/PublicEndpoint";
import { publicHead } from "~/features/publishing/public-head";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/$slug/$endpoint")({
  loader: async ({ context, params }) => {
    const [site, endpoint] = await notFoundOnMissing(
      Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.public.site.queryOptions({ slug: params.slug }),
        ),
        context.queryClient.ensureQueryData(
          context.trpc.public.endpoint.queryOptions(params),
        ),
      ]),
    );
    return {
      title: `${endpoint.name ?? endpointKey(endpoint)} · ${site.outline.name}`,
      description: endpoint.about,
      path: `${params.slug}/${params.endpoint}`,
      preview: site.preview,
    };
  },
  head: ({ loaderData }) => (loaderData ? publicHead(loaderData) : {}),
  component: PublicEndpoint,
});
