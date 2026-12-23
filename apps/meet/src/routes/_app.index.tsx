import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { MeetingsPage } from "~/features/meetings/components/MeetingsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.summary.settings.queryOptions(),
        ),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Meetings · Soroi Meet" }] };
    const { meta, links } = landingHead("meet", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: MeetingsPage,
});
