import { createFileRoute } from "@tanstack/react-router";
import { documentTitle } from "~/features/documents/document-cache";
import { SharedDocument } from "~/features/shares/components/SharedDocument";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/s/$shareId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.documents.shared.queryOptions({
          shareId: params.shareId,
        }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${documentTitle(loaderData?.title ?? "")} · Soroi Docs` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedDocument,
});
