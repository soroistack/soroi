import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { MonitorsPage } from "~/features/monitors/components/MonitorsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  head: ({ match }) =>
    match.context.landing
      ? landingHead("status", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Monitors · Soroi Status" }] },
  component: MonitorsPage,
});
