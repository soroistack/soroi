import { createFileRoute } from "@tanstack/react-router";
import { pageTitle } from "~/features/pages/page-cache";
import { SharedPage } from "~/features/shares/components/SharedPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/s/$shareId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.pages.shared.queryOptions({ shareId: params.shareId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${pageTitle(loaderData?.title ?? "")} · Soroi Notes` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedPage,
});
