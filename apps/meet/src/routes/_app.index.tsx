import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { MeetingsPage } from "~/features/meetings/components/MeetingsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.summary.settings.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("meet", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Meetings · Soroi Meet" }] },
  component: MeetingsPage,
});
