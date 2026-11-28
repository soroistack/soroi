import type { ProjectRef, RunnerView } from "~/features/pipelines/pipelines";
import { RunnerProjects } from "~/features/pipelines/components/RunnerProjects";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

interface Props {
  runner: RunnerView;
  projects: ProjectRef[];
  isAdmin: boolean;
  onRemove: () => void;
}

export function RunnerRow({ runner: r, projects, isAdmin, onRemove }: Props) {
  const busy = r.running.length;
  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`size-2 shrink-0 rounded-full ${!r.online ? "bg-line-strong" : busy > 0 ? "animate-breathe bg-accent" : "bg-ion"}`}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{r.name}</span>
          <span className="text-caption text-fg-subtle block">
            {!r.online ? "Offline" : busy > 0 ? "Running jobs" : "Idle"},{" "}
            {r.executor || "unknown"} executor, pgit {r.version || "?"}
            {r.lastSeenAt && !r.online && (
              <>
                , last seen <RelativeTime unix={r.lastSeenAt} />
              </>
            )}
          </span>
        </span>
        {r.labels.map((l) => (
          <Badge key={l} mono>
            {l}
          </Badge>
        ))}
        <span
          className="flex items-center gap-1"
          title={`${busy} of ${r.capacity} slots busy`}
          aria-label={`${busy} of ${r.capacity} slots busy`}
        >
          {Array.from({ length: r.capacity }, (_, i) => (
            <span
              key={i}
              className={`h-3 w-1.5 rounded-sm ${i < busy ? "bg-accent" : "bg-raised"}`}
            />
          ))}
        </span>
        <span
          className="text-fg-muted w-24 text-right font-mono text-xs"
          title="Share of the last 24 hours spent on jobs"
        >
          {r.busy24h}% of 24h
        </span>
        <Button size="sm" variant="danger" onClick={onRemove}>
          Remove
        </Button>
      </div>
      <RunnerProjects runner={r} projects={projects} isAdmin={isAdmin} />
      {r.running.length > 0 && (
        <ul className="mt-2 ml-5 space-y-1">
          {r.running.map((j) => (
            <li key={j.jobId} className="text-caption text-fg-muted">
              <Link
                href={`/${j.repo}/jobs/${j.jobId}`}
                className="text-fg hover:text-accent font-mono"
              >
                {j.repo} {j.name}
              </Link>{" "}
              started <RelativeTime unix={j.startedAt} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
