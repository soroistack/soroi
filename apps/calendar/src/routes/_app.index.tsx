import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { landingShots } from "~/features/landing/landing-shots";
import { CalendarPage } from "~/features/views/components/CalendarPage";
import { isDayKey, todayIn, viewDays, VIEWS } from "~/features/views/days";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

const searchSchema = z.object({
  // Week when missing, so plain links to "/" need no search params.
  view: z.enum(VIEWS).optional().catch(undefined),
  date: z.string().refine(isDayKey).optional().catch(undefined),
  // A new event to fill in, from a link of another app (Soroi Meet's "Calendar" button).
  title: z.string().max(200).optional().catch(undefined),
  start: z.iso.datetime({ offset: true }).optional().catch(undefined),
  end: z.iso.datetime({ offset: true }).optional().catch(undefined),
  place: z.string().max(200).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    if (context.landing) return { today: "", now: new Date() };
    const timeZone = context.session.timeZone;
    const today = todayIn(timeZone);
    const { start, end } = viewDays(deps.view ?? "week", deps.date ?? today);
    await context.queryClient.ensureQueryData(
      context.trpc.events.agenda.queryOptions({ start, end, timeZone }),
    );
    return { today, now: new Date() };
  },
  head: ({ match }) => {
    if (!match.context.landing) return { meta: [{ title: "Soroi Calendar" }] };
    const { meta, links } = landingHead("calendar", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: CalendarPage,
});
