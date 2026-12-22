import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { BreadcrumbList } from "~/features/issues/components/BreadcrumbList";
import { EventNav } from "~/features/issues/components/EventNav";
import { EventsChart } from "~/features/issues/components/EventsChart";
import { IssueHeader } from "~/features/issues/components/IssueHeader";
import { ReleaseInfo } from "~/features/issues/components/ReleaseInfo";
import { RequestPanel } from "~/features/issues/components/RequestPanel";
import { StackTrace } from "~/features/issues/components/StackTrace";
import { TagList } from "~/features/issues/components/TagList";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/issues/$issueId");

export function IssuePage() {
  const trpc = useTRPC();
  const { project, issueId } = route.useParams();
  const { event: eventId } = route.useSearch();
  const { data } = useSuspenseQuery(
    trpc.issues.get.queryOptions({
      project,
      issueId: Number(issueId),
      eventId,
    }),
  );
  const { issue, event } = data;

  return (
    <div className="flex flex-col">
      <IssueHeader
        project={project}
        issue={issue}
        request={event.request}
        prompt={data.prompt}
        now={data.now}
      />
      <div className="grid gap-8 px-4 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <main className="flex min-w-0 flex-col gap-8">
          {issue.eventCount > 1 ? (
            <EventsChart timeline={issue.timeline} now={data.now} />
          ) : null}
          <EventNav
            project={project}
            issueId={issue.id}
            event={event}
            now={data.now}
          />
          {event.exception ? <StackTrace exception={event.exception} /> : null}
          {event.request || event.user ? (
            <RequestPanel request={event.request} user={event.user} />
          ) : null}
          {event.breadcrumbs.length > 0 ? (
            <BreadcrumbList breadcrumbs={event.breadcrumbs} />
          ) : null}
        </main>
        <aside className="flex flex-col gap-6">
          <ReleaseInfo issue={issue} />
          <TagList tags={issue.tags} />
        </aside>
      </div>
    </div>
  );
}
