import { useState } from "react";
import { commitTitle, sortBranches } from "~/features/git/git";
import { Icon } from "~/ui/Icon";

interface Commit {
  id: string;
  repo: string;
  sha: string;
  subject: string;
  url: string;
  author: string;
  branches: string[];
}

const chip = "rounded-chip bg-raised px-1.5 py-0.5 font-mono text-xs";
const repoName = (repo: string) => repo.split("/").at(-1) ?? repo;

export function IssueCommits({ commits }: { commits: Commit[] }) {
  const [open, setOpen] = useState(false);
  const repos = [...new Set(commits.map((c) => c.repo))];
  return (
    <div className="flex flex-col gap-1.5 px-2.5 pb-1 text-sm">
      {repos.map((repo) => {
        const branches = sortBranches(
          commits.filter((c) => c.repo === repo).flatMap((c) => c.branches),
        );
        return (
          <div key={repo} className="flex flex-wrap items-center gap-1.5">
            <span className="text-fg-subtle w-full text-xs">
              {repoName(repo)}
            </span>
            {branches.length > 0 ? (
              branches.map((b) => (
                <span key={b} className={chip}>
                  {b}
                </span>
              ))
            ) : (
              <span className="text-fg-subtle text-xs">no branch left</span>
            )}
          </div>
        );
      })}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="text-fg-subtle hover:text-fg flex cursor-pointer items-center gap-1 self-start text-xs transition-colors"
      >
        <Icon
          name="chevron"
          className={`size-3 transition-transform ${open ? "" : "-rotate-90"}`}
        />
        {commits.length} {commits.length === 1 ? "commit" : "commits"}
      </button>
      {open && (
        <ul className="flex flex-col gap-2">
          {commits.map((c) => {
            const title = commitTitle(c.subject);
            return (
              <li key={c.id} className="flex flex-col gap-0.5">
                <span className="text-fg-muted">
                  {title.type && (
                    <span className="text-fg-subtle mr-1.5 font-mono text-xs">
                      {title.type}
                    </span>
                  )}
                  {title.summary}
                </span>
                <span className="text-fg-subtle flex flex-wrap items-center gap-x-1.5 text-xs">
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-fg font-mono transition-colors"
                  >
                    {c.sha.slice(0, 7)}
                  </a>
                  <span>{c.author}</span>
                  {repos.length > 1 && <span>{repoName(c.repo)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
