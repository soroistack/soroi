import { useSuspenseQuery } from "@tanstack/react-query";
import { RepoList } from "~/features/repos/components/RepoList";
import { WorkspaceList } from "~/features/workspaces/components/WorkspaceList";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Icon } from "~/ui/Icon";
import { Kbd } from "~/ui/Kbd";
import { Link } from "~/ui/Link";

export function HomePage() {
  const trpc = useTRPC();
  const { data: repos } = useSuspenseQuery(trpc.repos.mine.queryOptions());
  return (
    <div className="grid gap-8 md:grid-cols-[14rem_1fr] md:gap-10">
      <WorkspaceList />
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display sm:text-title text-2xl font-medium tracking-tight">
              Repositories
            </h1>
            <p className="text-fg-subtle font-mono text-xs">
              {repos.length}{" "}
              {repos.length === 1 ? "repository" : "repositories"}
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
            <p className="text-fg-subtle mt-4 hidden flex-wrap items-center gap-1.5 text-xs sm:flex">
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
