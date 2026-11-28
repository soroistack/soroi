import type { RepoHeader } from "~/features/browse/browse";
import type { JobView } from "~/features/pipelines/pipelines";
import { StateBadge } from "~/features/pipelines/components/StateBadge";
import { duration } from "~/features/pipelines/pipelines";
import { jobUrl } from "~/features/pipelines/urls";
import { Link } from "~/ui/Link";
import { useNow } from "~/ui/now-context";

export function JobCard({ repo, job }: { repo: RepoHeader; job: JobView }) {
  const now = useNow();
  return (
    <Link
      href={jobUrl(repo, job.id)}
      className="rounded-control border-line bg-surface hover:border-accent/50 focus:border-accent/50 flex items-center gap-3 border px-3 py-2.5 transition-colors outline-none"
    >
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {job.name}
      </span>
      <span className="text-2xs text-fg-subtle font-mono">
        {duration(job.startedAt, job.finishedAt, now)}
      </span>
      <StateBadge state={job.state} />
    </Link>
  );
}
