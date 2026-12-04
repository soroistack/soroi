import { createFileRoute } from "@tanstack/react-router";
import { RepeatingPage } from "~/features/events/components/RepeatingPage";
import { todayIn } from "~/features/views/days";

export const Route = createFileRoute("/_app/repeating")({
  loader: async ({ context }) => {
    const timeZone = context.session.timeZone;
    await context.queryClient.ensureQueryData(
      context.trpc.events.series.queryOptions({ timeZone }),
    );
    return { today: todayIn(timeZone) };
  },
  head: () => ({ meta: [{ title: "Repeating events · Soroi Calendar" }] }),
  component: RepeatingPage,
});
