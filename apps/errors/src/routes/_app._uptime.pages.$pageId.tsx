import { createFileRoute } from "@tanstack/react-router";
import { PageEditor } from "~/features/pages/components/PageEditor";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/_uptime/pages/$pageId")({
  loader: async ({ context, params }) => {
    const item = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.pages.get.queryOptions({ id: params.pageId }),
      ),
    );
    return { title: item.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Status page"} · Soroi Monitor` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { pageId } = Route.useParams();
  return <PageEditor key={pageId} pageId={pageId} />;
}
