import type { Job, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { jobUrl } from "../browse/urls";
import { duration } from "./duration";
import { StateBadge } from "./StateBadge";

export function JobCard({ repo, job }: { repo: RepoContext; job: Job }) {
  return (
    <Link
      navRow
      href={jobUrl(repo, job.id)}
      className="flex items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5 outline-none transition-colors hover:border-accent/50 focus:border-accent/50"
    >
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{job.name}</span>
      <span className="font-mono text-2xs text-fg-subtle">{duration(job.startedAt, job.finishedAt)}</span>
      <StateBadge state={job.state} />
    </Link>
  );
}
