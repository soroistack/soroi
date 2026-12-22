import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Signed in, the home page is the log.
export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => {
    if (context.landing) return;
    throw redirect({ to: "/emails" });
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("send", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Send" }] },
  component: () => null,
});
