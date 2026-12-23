import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// The link of a calendar from iCal, when it was read last, and a button to read it now.
export function FeedSection({ calendar }: { calendar: VisibleCalendarRow }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const sync = useMutation(
    trpc.calendars.refresh.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.calendars.list.queryKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.events.agenda.pathKey(),
        });
        toast.success("Synced.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const synced = calendar.feedSyncedAt
    ? `Synced ${formatDistanceToNow(calendar.feedSyncedAt, { addSuffix: true })}.`
    : "Not synced yet.";

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">From a link</h3>
      {calendar.feedUrl ? (
        <p className="text-fg-muted text-caption break-all">
          {calendar.feedUrl}
        </p>
      ) : null}
      <p className="text-fg-subtle text-caption">
        {synced} Soroi reads the link every 15 minutes. Its events change only
        at the source.
      </p>
      {calendar.feedError ? (
        <p className="text-danger text-caption">{calendar.feedError}</p>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        loading={sync.isPending}
        className="self-start"
        onClick={() => sync.mutate({ calendarId: calendar.id })}
      >
        Sync now
      </Button>
    </section>
  );
}
