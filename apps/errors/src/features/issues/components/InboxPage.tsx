import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { InboxEmpty } from "~/features/issues/components/InboxEmpty";
import { InboxToolbar } from "~/features/issues/components/InboxToolbar";
import { IssueRow } from "~/features/issues/components/IssueRow";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/");

export function InboxPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const search = route.useSearch();
  const tab = search.tab ?? "inbox";
  const { data } = useSuspenseQuery(
    trpc.issues.list.queryOptions({
      project,
      tab,
      query: search.q,
    }),
  );
  const { data: projectData } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project }),
  );

  return (
    <div className="flex flex-col">
      <InboxToolbar counts={projectData.counts} />
      {data.issues.length === 0 ? (
        <InboxEmpty tab={tab} filtered={Boolean(search.q)} />
      ) : (
        <ul className="divide-line flex flex-col divide-y">
          {data.issues.map((issue) => (
            <li key={issue.id}>
              <IssueRow project={project} issue={issue} now={data.now} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
