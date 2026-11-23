import type { PageOf } from "../app/types";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { RepoList } from "./RepoList";
import { WorkspaceList } from "./WorkspaceList";

export function HomePage({ page }: { page: PageOf<"home"> }) {
  const { repos } = page.data;
  return (
    <div className="grid gap-8 md:grid-cols-[14rem_1fr] md:gap-10">
      <WorkspaceList workspaces={page.viewer?.workspaces ?? []} />
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-2xl font-medium tracking-tight sm:text-title">Repositories</h1>
            <p className="font-mono text-xs text-fg-subtle">
              {repos.length} {repos.length === 1 ? "repository" : "repositories"}
            </p>
          </div>
          <Link href="/new" className={buttonClasses("primary", "md")}>
            <Icon name="plus" className="size-4" />
            New repository
          </Link>
        </div>
        {repos.length > 0 ? (
          <>
            <RepoList repos={repos} />
            <p className="mt-4 hidden flex-wrap items-center gap-1.5 text-xs text-fg-subtle sm:flex">
              <Kbd>⌘K</Kbd> to jump to any repository, file or line of code
            </p>
          </>
        ) : (
          <EmptyState title="No repositories yet" icon="book">
            <Link href="/new" className="text-accent hover:underline">
              Create your first repository
            </Link>
            .
          </EmptyState>
        )}
      </div>
    </div>
  );
}
