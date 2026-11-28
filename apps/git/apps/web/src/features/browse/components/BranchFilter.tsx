import { useRouter } from "@tanstack/react-router";
import { graphUrl } from "~/features/browse/graph";
import { Icon } from "~/ui/Icon";

export function BranchFilter({
  repo,
  branch,
}: {
  repo: { namespace: string; name: string; branches: string[] };
  branch: string;
}) {
  const router = useRouter();
  return (
    <label className="rounded-control border-line-strong bg-raised/70 hover:border-accent/50 hover:bg-raised relative flex h-8 max-w-64 min-w-0 items-center border transition-colors">
      <Icon
        name="branch"
        className="text-accent pointer-events-none absolute left-2.5 size-3.5"
      />
      <select
        aria-label="Branch"
        value={branch}
        onChange={(e) =>
          void router.navigate({ href: graphUrl(repo, e.target.value) })
        }
        className="rounded-control text-fg h-full min-w-0 cursor-pointer appearance-none truncate bg-transparent pr-7 pl-8 font-mono text-xs"
      >
        <option value="">All branches</option>
        {repo.branches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
      <Icon
        name="chevron"
        className="text-fg-subtle pointer-events-none absolute right-2 size-3.5 rotate-90"
      />
    </label>
  );
}
