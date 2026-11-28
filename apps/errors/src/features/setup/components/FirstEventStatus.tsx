import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

// Polls until the first error arrives, so the person sees it work without reloading.
export function FirstEventStatus({ project }: { project: string }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery({
    ...trpc.projects.get.queryOptions({ project }),
    refetchInterval: (query) => (query.state.data?.latestEvent ? false : 2000),
  });
  const latest = data.latestEvent;

  if (!latest) {
    return (
      <div className="rounded-control border-line bg-surface flex items-center gap-3 border px-4 py-3">
        <span className="relative flex size-2.5">
          <span className="bg-accent absolute inline-flex size-full animate-ping rounded-full opacity-60" />
          <span className="bg-accent relative inline-flex size-2.5 rounded-full" />
        </span>
        <span className="text-sm">Waiting for the first error…</span>
        <span className="text-caption text-fg-subtle">
          This box updates by itself.
        </span>
      </div>
    );
  }
  return (
    <div className="rounded-control border-add/30 bg-add-bg flex flex-wrap items-center gap-3 border px-4 py-3">
      <span className="bg-add size-2.5 rounded-full" />
      <span className="text-sm">
        Hibi works. The last error came in{" "}
        {formatRelative(latest.timestamp, data.now)}.
      </span>
      <Link
        to="/p/$project/issues/$issueId"
        params={{ project, issueId: String(latest.issueId) }}
        className="text-accent text-sm font-medium hover:underline"
      >
        Open it
      </Link>
    </div>
  );
}
