import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => {
    if (context.landing) return;
    throw redirect({ to: "/mail" });
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("mail", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Mail" }] },
  component: () => null,
});
