import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { BranchListItem } from "~/features/branches/components/BranchListItem";
import { NewBranchDialog } from "~/features/branches/components/NewBranchDialog";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/branches/");

export function BranchesPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const { data: branches } = useSuspenseQuery(
    trpc.branches.list.queryOptions({ project }),
  );
  const open = branches.filter((row) => !row.mergedAt);
  const merged = branches.filter((row) => row.mergedAt);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="text-fg-muted max-w-prose text-sm">
          A branch holds a feature's texts and keys, like a git branch.{" "}
          <code className="text-fg font-mono">translate pull</code> keeps
          writing main until you merge it. The feature's own git branch reads
          them with{" "}
          <code className="text-fg font-mono">
            translate pull --branch &lt;name&gt;
          </code>
          .
        </p>
        <NewBranchDialog slug={project} />
      </div>

      {open.length === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-2 border border-dashed p-8">
          <p className="font-medium">No open branches</p>
          <p className="text-fg-muted text-sm">
            Create one for a feature, then edit its texts on Texts with the
            branch picked. Agents can write to it over MCP, and{" "}
            <code className="font-mono">translate push --branch</code> sends a
            feature's new keys.
          </p>
        </div>
      ) : (
        <ul className="divide-line rounded-panel border-line bg-surface flex flex-col divide-y border">
          {open.map((row) => (
            <BranchListItem key={row.id} slug={project} branch={row} />
          ))}
        </ul>
      )}

      {merged.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-caption text-fg-muted font-medium">Merged</h2>
          <ul className="divide-line rounded-panel border-line bg-surface flex flex-col divide-y border">
            {merged.map((row) => (
              <BranchListItem key={row.id} slug={project} branch={row} />
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
