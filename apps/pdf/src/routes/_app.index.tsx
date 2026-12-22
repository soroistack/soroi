import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PdfListPage } from "~/features/list/components/PdfListPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.pdfs.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("pdf", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "PDFs · Soroi PDF" }] },
  component: PdfListPage,
});
