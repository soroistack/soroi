import type { MergeChoice } from "~/features/branches/branches";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { GitBranch, GitMerge } from "lucide-react";
import {
  isConflict,
  MAIN_BRANCH,
  mergeItemId,
} from "~/features/branches/branches";
import { BranchTextRow } from "~/features/branches/components/BranchTextRow";
import { DeleteBranchDialog } from "~/features/branches/components/DeleteBranchDialog";
import { MergeBranchDialog } from "~/features/branches/components/MergeBranchDialog";
import { RefSelect } from "~/features/branches/components/RefSelect";
import { ChangeListItem } from "~/features/translations/components/ChangeListItem";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { formatTime } from "~/ui/format-time";
import { inputClasses } from "~/ui/input-classes";

const route = getRouteApi("/_app/p/$project/branches/$branch");

export function BranchPage() {
  const trpc = useTRPC();
  const navigate = route.useNavigate();
  const { project, branch: name } = route.useParams();
  const { into, from } = route.useSearch();
  const { data: branch } = useSuspenseQuery(
    trpc.branches.get.queryOptions({ project, branch: name, into, from }),
  );
  const { data: all } = useSuspenseQuery(
    trpc.branches.list.queryOptions({ project }),
  );
  const [choices, setChoices] = useState<Record<string, MergeChoice>>({});
  const merged = Boolean(branch.mergedAt);
  const incoming = Boolean(from);
  const parent = branch.parentName ?? MAIN_BRANCH;
  const others = all
    .filter((row) => !row.mergedAt && row.name !== name)
    .map((row) => row.name);
  const conflicts = merged ? [] : branch.items.filter(isConflict);
  const unresolved = conflicts.filter(
    (item) => !choices[mergeItemId(item.key, item.locale)],
  ).length;
  const newKeys = branch.newKeys.filter((item) => !item.onTarget);
  const other = incoming ? branch.source : branch.target;

  function pick(direction: "into" | "from", ref: string) {
    setChoices({});
    void navigate({
      search: {
        into: direction === "into" && ref !== parent ? ref : undefined,
        from: direction === "from" ? ref : undefined,
      },
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8">
      <Link
        to="/p/$project/branches"
        params={{ project }}
        className="text-fg-muted hover:text-fg text-sm"
      >
        All branches
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="font-display flex items-center gap-2 text-xl font-medium tracking-tight">
            {merged ? (
              <GitMerge className="text-fg-subtle size-5" />
            ) : (
              <GitBranch className="text-plasma size-5" />
            )}
            <span className="truncate font-mono">{name}</span>
          </h2>
          <p className="text-caption text-fg-subtle flex flex-wrap items-center gap-2">
            {merged ? (
              <Badge>Merged</Badge>
            ) : conflicts.length > 0 ? (
              <Badge tone="danger">
                {conflicts.length}{" "}
                {conflicts.length === 1 ? "conflict" : "conflicts"} with {other}
              </Badge>
            ) : (
              <Badge tone="branch">Open</Badge>
            )}
            <span>
              from <span className="font-mono">{parent}</span>
            </span>
            {branch.summary
              ? `${branch.summary.createdBy ?? "Someone"} started it ${formatTime(branch.summary.createdAt)}`
              : null}
            {merged && branch.summary?.mergeChangeNumber ? (
              <Link
                to="/p/$project/changes/$number"
                params={{
                  project,
                  number: String(branch.summary.mergeChangeNumber),
                }}
                className="text-fg-muted hover:text-accent"
              >
                · merged in #{branch.summary.mergeChangeNumber}
              </Link>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {merged ? null : (
            <Link
              to="/p/$project"
              params={{ project }}
              search={{ branch: name }}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Edit texts
            </Link>
          )}
          <DeleteBranchDialog slug={project} branch={name} merged={merged} />
        </div>
      </div>

      {merged ? null : (
        <section className="rounded-panel border-line bg-surface flex flex-wrap items-center gap-3 border px-5 py-4">
          <select
            aria-label="Merge direction"
            value={incoming ? "from" : "into"}
            onChange={(event) =>
              pick(
                event.currentTarget.value === "from" ? "from" : "into",
                event.currentTarget.value === "from" ? parent : branch.target,
              )
            }
            className={cn(
              inputClasses,
              "h-9 w-auto cursor-pointer font-medium",
            )}
          >
            <option value="into">Merge {name} into</option>
            <option value="from">Bring into {name} from</option>
          </select>
          <RefSelect
            label={incoming ? "Merge from" : "Merge into"}
            value={other}
            branches={others}
            onChange={(ref) => pick(incoming ? "from" : "into", ref)}
            className="w-56"
          />
          <span className="text-caption text-fg-subtle grow">
            {incoming
              ? `${other}'s changes come into ${name}. ${name} stays open.`
              : branch.target === MAIN_BRANCH
                ? `${name} closes after the merge.`
                : `${name} stays open after the merge.`}
          </span>
          <MergeBranchDialog
            slug={project}
            source={branch.source}
            target={branch.target}
            choices={choices}
            unresolved={unresolved}
            texts={branch.items.filter((item) => item.status !== "same").length}
            newKeys={newKeys.length}
          />
        </section>
      )}

      {newKeys.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h3 className="text-caption text-fg-muted font-medium">
            New keys ({newKeys.length})
          </h3>
          <ul className="rounded-panel border-line bg-surface divide-line flex flex-col divide-y border">
            {newKeys.map((item) => (
              <li key={item.key} className="flex flex-wrap gap-x-4 px-5 py-3">
                <Link
                  to="/p/$project"
                  params={{ project }}
                  search={{ branch: name, key: item.key, q: item.key }}
                  className="text-caption hover:text-accent font-mono"
                >
                  {item.key}
                </Link>
                {item.description ? (
                  <span className="text-caption text-fg-muted">
                    {item.description}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-caption text-fg-muted font-medium">
          Texts ({branch.items.length})
          {conflicts.length > 0
            ? ` · pick a side for ${unresolved} of ${conflicts.length} conflicts`
            : null}
        </h3>
        {branch.items.length === 0 ? (
          <p className="rounded-panel border-line-strong text-fg-muted border border-dashed p-6 text-sm">
            No texts changed yet.{" "}
            {merged ? null : (
              <Link
                to="/p/$project"
                params={{ project }}
                search={{ branch: name }}
                className="text-accent hover:underline"
              >
                Edit texts on this branch
              </Link>
            )}
          </p>
        ) : (
          <ul className="rounded-panel border-line bg-surface divide-line flex flex-col divide-y border">
            {branch.items.map((item) => {
              const id = mergeItemId(item.key, item.locale);
              return (
                <BranchTextRow
                  key={id}
                  slug={project}
                  branch={name}
                  source={branch.source}
                  target={branch.target}
                  item={item}
                  merged={merged}
                  choice={choices[id]}
                  onChoose={(choice) =>
                    setChoices((current) => ({ ...current, [id]: choice }))
                  }
                />
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-caption text-fg-muted font-medium">
          Changes on this branch ({branch.changes.length})
        </h3>
        {branch.changes.length === 0 ? (
          <p className="text-caption text-fg-subtle">None yet.</p>
        ) : (
          <ol className="divide-line rounded-panel border-line bg-surface flex flex-col divide-y border">
            {branch.changes.map((change) => (
              <ChangeListItem
                key={change.id}
                slug={project}
                change={change}
                hideSource
              />
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
