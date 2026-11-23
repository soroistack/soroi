import type { PageOf } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { RepoList } from "./RepoList";

export function HomePage({ page }: { page: PageOf<"home"> | PageOf<"explore"> }) {
  const mine = page.kind === "home";
  const { repos } = page.data;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">{mine ? "Repositories" : "Public repositories"}</h1>
        {mine && (
          <Link href="/new" className="flex h-8 items-center gap-2 rounded-md bg-accent px-3 text-sm font-medium text-accent-fg hover:brightness-110">
            New repository
          </Link>
        )}
      </div>
      {repos.length > 0 ? (
        <>
          <RepoList repos={repos} />
          <p className="mt-3 flex items-center gap-1.5 text-xs text-faint">
            <Kbd>j</Kbd>
            <Kbd>k</Kbd> to move, <Kbd>↵</Kbd> to open, <Kbd>⌘K</Kbd> to jump anywhere
          </p>
        </>
      ) : mine ? (
        <EmptyState title="No repositories yet">
          <Link href="/new" className="text-accent hover:underline">
            Create your first repository
          </Link>{" "}
          or press <Kbd>n</Kbd>.
        </EmptyState>
      ) : (
        <EmptyState title="Nothing public here yet" />
      )}
    </div>
  );
}
