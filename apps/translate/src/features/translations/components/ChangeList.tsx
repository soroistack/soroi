import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ChangeListItem } from "~/features/translations/components/ChangeListItem";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/changes/");

export function ChangeList() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const { before } = route.useSearch();
  const { data: changes } = useSuspenseQuery(
    trpc.translations.changes.queryOptions({ project, beforeNumber: before }),
  );
  const last = changes.at(-1);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 sm:px-8">
      {changes.length === 0 ? (
        <p className="text-fg-muted">
          No changes yet. Every edit, push and MCP write shows up here with its
          reason.
        </p>
      ) : (
        <ol className="divide-line rounded-panel border-line bg-surface flex flex-col divide-y border">
          {changes.map((change) => (
            <ChangeListItem key={change.id} slug={project} change={change} />
          ))}
        </ol>
      )}
      <div className="flex gap-4 text-sm">
        {before ? (
          <Link
            from="/p/$project/changes/"
            search={{}}
            className="text-accent hover:underline"
          >
            Newest
          </Link>
        ) : null}
        {last && last.number > 1 && changes.length === 50 ? (
          <Link
            from="/p/$project/changes/"
            search={{ before: last.number }}
            className="text-accent hover:underline"
          >
            Older changes
          </Link>
        ) : null}
      </div>
    </main>
  );
}
