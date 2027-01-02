import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { CallSummary } from "~/features/summary/components/CallSummary";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/m/$meetingId");

export function MeetingSummaryPage() {
  const trpc = useTRPC();
  const { meetingId } = route.useParams();
  const { data } = useSuspenseQuery(
    trpc.summary.ofMeeting.queryOptions({ meetingId }),
  );
  return (
    <>
      <PageHeader title={data.title} />
      {data.calls.length === 0 ? (
        <p className="text-fg-muted">
          No summary yet. Turn the AI summary on in a call.
        </p>
      ) : (
        data.calls.map((call) => (
          <CallSummary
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
