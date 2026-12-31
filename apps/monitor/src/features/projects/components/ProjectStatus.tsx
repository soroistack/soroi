import { Link } from "@tanstack/react-router";
import { formatRelative } from "~/ui/format-relative";

export function ProjectStatus({
  project,
  latest,
  now,
}: {
  project: string;
  latest: { issueId: number; timestamp: Date } | null;
  now: Date;
}) {
  if (!latest) {
    return (
      <Link
        to="/p/$project/setup"
        params={{ project }}
        className="text-caption text-fg-muted hover:text-fg flex items-center gap-2"
      >
        <span className="relative flex size-2">
          <span className="bg-accent absolute inline-flex size-full animate-ping rounded-full opacity-60" />
          <span className="bg-accent relative inline-flex size-2 rounded-full" />
        </span>
        Waiting for the first error
      </Link>
    );
  }
  return (
    <span className="text-caption text-fg-muted flex items-center gap-2">
      <span className="bg-add size-2 rounded-full" />
      Last error {formatRelative(latest.timestamp, now)}
    </span>
  );
}
