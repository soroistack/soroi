import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { PagesPage } from "~/features/pages/components/PagesPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.pages.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("notes", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Pages · Soroi Notes" }] },
  component: PagesPage,
});
