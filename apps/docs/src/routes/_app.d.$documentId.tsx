import { createFileRoute } from "@tanstack/react-router";
import { DocumentRoute } from "~/features/documents/components/DocumentRoute";
import { documentTitle } from "~/features/documents/document-cache";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/d/$documentId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.documents.get.queryOptions({
          documentId: params.documentId,
        }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${documentTitle(loaderData?.document.title ?? "")} · Soroi Docs`,
      },
    ],
  }),
  component: DocumentRoute,
});
