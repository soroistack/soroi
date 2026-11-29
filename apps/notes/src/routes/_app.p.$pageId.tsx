import { createFileRoute } from "@tanstack/react-router";
import { PageRoute } from "~/features/pages/components/PageRoute";
import { pageTitle } from "~/features/pages/page-cache";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$pageId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.pages.get.queryOptions({ pageId: params.pageId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${pageTitle(loaderData?.page.title ?? "")} · Soroi Notes` },
    ],
  }),
  component: PageRoute,
});
