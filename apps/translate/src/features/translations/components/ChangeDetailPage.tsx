import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ChangeByline } from "~/features/translations/components/ChangeByline";
import { RevisionLine } from "~/features/translations/components/RevisionLine";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/changes/$number");

export function ChangeDetailPage() {
  const trpc = useTRPC();
  const { project, number } = route.useParams();
  const { data: change } = useSuspenseQuery(
    trpc.translations.change.queryOptions({ project, number: Number(number) }),
  );
  const byKey = new Map<string, typeof change.revisions>();
  for (const revision of change.revisions) {
    byKey.set(revision.keyName, [
      ...(byKey.get(revision.keyName) ?? []),
      revision,
    ]);
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-8">
      <Link
        to="/p/$project/changes"
        params={{ project }}
        className="text-fg-muted hover:text-fg text-sm"
      >
        All changes
      </Link>
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-medium tracking-tight">
          {change.message}
        </h2>
        <ChangeByline
          number={change.number}
          slug={project}
          authorName={change.authorName}
          source={change.source}
          tokenName={change.tokenName}
          branch={change.branch}
          mergedBranch={change.mergedBranch}
          createdAt={change.createdAt}
        />
      </div>
      <ul className="divide-line rounded-panel border-line bg-surface flex flex-col divide-y border">
        {[...byKey].map(([keyName, revisions]) => (
          <li
            key={keyName}
            className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:gap-6"
          >
            <div className="sm:w-64 sm:shrink-0">
              {revisions[0]?.keyExists || change.branch ? (
                <Link
                  to="/p/$project"
                  params={{ project }}
                  search={{
                    key: keyName,
                    q: keyName,
                    branch: change.branch ?? undefined,
                  }}
                  className="text-caption hover:text-accent font-mono break-all"
                >
                  {keyName}
                </Link>
              ) : (
                <span className="text-caption text-fg-muted font-mono break-all">
                  {keyName}
                </span>
              )}
            </div>
            <ul className="flex min-w-0 flex-1 flex-col gap-2.5">
              {revisions.map((revision) => (
                <RevisionLine key={revision.id} revision={revision} />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
