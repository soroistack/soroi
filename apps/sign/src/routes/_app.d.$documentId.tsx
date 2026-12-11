import { createFileRoute } from "@tanstack/react-router";
import { DocumentPage } from "~/features/documents/components/DocumentPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/d/$documentId")({
  loader: async ({ context, params }) => {
    const doc = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.documents.get.queryOptions({
          documentId: params.documentId,
        }),
      ),
    );
    return { title: doc.title };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Document"} · Soroi Sign` }],
  }),
  component: DocumentPage,
});
