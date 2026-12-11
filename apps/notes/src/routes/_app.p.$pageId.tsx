import { createFileRoute } from "@tanstack/react-router";
import { PageRoute } from "~/features/pages/components/PageRoute";
import { pageTitle } from "~/features/pages/page-cache";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$pageId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.pages.get.queryOptions({ pageId: params.pageId }),
        ),
      ),
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.access.list.queryOptions({ pageId: params.pageId }),
        ),
      ),
    ]);
    return data;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${pageTitle(loaderData?.page.title ?? "")} · Soroi Notes` },
    ],
  }),
  component: PageRoute,
});
