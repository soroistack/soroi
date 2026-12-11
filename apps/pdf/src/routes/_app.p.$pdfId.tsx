import { createFileRoute } from "@tanstack/react-router";
import { PdfPage } from "~/features/editor/components/PdfPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/p/$pdfId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.pdfs.get.queryOptions({ id: params.pdfId }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "PDF"} · Soroi PDF` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { pdfId } = Route.useParams();
  return <PdfPage id={pdfId} />;
}
