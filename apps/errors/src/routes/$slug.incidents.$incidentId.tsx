import { createFileRoute } from "@tanstack/react-router";
import { PublicIncidentPage } from "~/features/public/components/PublicIncidentPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/$slug/incidents/$incidentId")({
  loader: async ({ context, params }) => {
    const data = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.public.incident.queryOptions({
          slug: params.slug,
          id: params.incidentId,
        }),
      ),
    );
    return {
      title: `${data.incident.title} · ${data.page.title} status`,
      preview: data.page.preview,
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.title ?? "Incident" },
      ...(loaderData?.preview ? [{ name: "robots", content: "noindex" }] : []),
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { slug, incidentId } = Route.useParams();
  return <PublicIncidentPage slug={slug} incidentId={incidentId} />;
}
