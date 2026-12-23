import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { CallNotesSection } from "~/features/notes/components/CallNotesSection";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/m/$meetingId");

export function MeetingNotesPage() {
  const trpc = useTRPC();
  const { meetingId } = route.useParams();
  const { data } = useSuspenseQuery(
    trpc.notes.ofMeeting.queryOptions({ meetingId }),
  );
  return (
    <>
      <PageHeader title={data.title} />
      {data.calls.length === 0 ? (
        <p className="text-fg-muted">
          No notes yet. Turn the transcript or the whiteboard on in a call.
        </p>
      ) : (
        data.calls.map((call) => (
          <CallNotesSection
            key={call.id}
            call={call}
            title={data.title}
            meetingId={meetingId}
          />
        ))
      )}
    </>
  );
}
