import { createFileRoute } from "@tanstack/react-router";
import { PublicStatusPage } from "~/features/public/components/PublicStatusPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

// A workspace's public status page. No login.
export const Route = createFileRoute("/$slug/")({
  loader: async ({ context, params }) => {
    const page = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.public.page.queryOptions({ slug: params.slug }),
      ),
    );
    return {
      title: page.title,
      summary: page.summary.text,
      preview: page.preview,
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.title} status` : "Status" },
      {
        name: "description",
        content: loaderData
          ? `${loaderData.summary}. Current status and incidents of ${loaderData.title}.`
          : "",
      },
      ...(loaderData?.preview ? [{ name: "robots", content: "noindex" }] : []),
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { slug } = Route.useParams();
  return <PublicStatusPage slug={slug} />;
}
