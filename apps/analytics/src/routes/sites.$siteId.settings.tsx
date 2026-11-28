import { createFileRoute } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";
import { SiteSettingsPage } from "~/features/sites/components/SiteSettingsPage";

export const Route = createFileRoute("/sites/$siteId/settings")({
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  loader: async ({ context, params }) => {
    const site = await context.queryClient.ensureQueryData(
      context.trpc.sites.get.queryOptions({ siteId: params.siteId }),
    );
    return { name: site.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `Settings · ${loaderData?.name ?? "App"} · Soroi Analytics` },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { siteId } = Route.useParams();
  return <SiteSettingsPage siteId={siteId} />;
}
