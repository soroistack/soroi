import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { InboxEmpty } from "~/features/issues/components/InboxEmpty";
import { InboxToolbar } from "~/features/issues/components/InboxToolbar";
import { IssueRow } from "~/features/issues/components/IssueRow";
import { ConnectPanel } from "~/features/setup/components/ConnectPanel";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/");

export function InboxPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const search = route.useSearch();
  const tab = search.tab ?? "inbox";
  const { data: projectData } = useSuspenseQuery({
    ...trpc.projects.get.queryOptions({ project }),
    refetchInterval: (query) => (query.state.data?.latestEvent ? false : 3000),
  });
  const { counts } = projectData;
  const waiting =
    !projectData.latestEvent &&
    counts.new + counts.regressed + counts.resolved + counts.ignored === 0;
  const { data } = useSuspenseQuery({
    ...trpc.issues.list.queryOptions({
      project,
      tab,
      query: search.q,
      environment: search.env,
    }),
    refetchInterval: waiting ? 3000 : false,
  });

  return (
    <div className="flex flex-col gap-4 px-4 py-6 sm:px-8">
      {waiting && tab === "inbox" && !search.q ? (
        <ConnectPanel
          project={project}
          platform={projectData.platform}
          dsn={projectData.dsn}
        />
      ) : (
        <>
          <InboxToolbar
            counts={data.counts}
            tab={tab}
            query={search.q}
            environments={data.environments}
            environment={search.env}
          />
          {data.issues.length === 0 ? (
            <InboxEmpty
              tab={tab}
              query={search.q}
              environment={search.env}
              resolved={data.counts.resolved}
            />
          ) : (
            <ul className="rounded-panel bg-surface divide-line flex flex-col divide-y overflow-hidden">
              {data.issues.map((issue) => (
                <li key={issue.id}>
                  <IssueRow issue={issue} now={data.now} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
