import type { PageOf } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { RepoList } from "./RepoList";

export function NamespacePage({ page }: { page: PageOf<"namespace"> }) {
  const { namespace, repos } = page.data;
  const isOrg = namespace.kind === "org";
  return (
    <div className="grid gap-8 md:grid-cols-[16rem_1fr]">
      <aside className="flex items-center gap-4 md:block">
        {isOrg ? (
          <div className="flex size-20 items-center justify-center rounded-lg bg-raised text-3xl font-semibold text-muted">
            {namespace.slug.slice(0, 1).toUpperCase()}
          </div>
        ) : (
          <Avatar name={namespace.slug} size="lg" />
        )}
        <div className="md:mt-4">
          <h1 className="text-xl font-semibold">{namespace.displayName || namespace.slug}</h1>
          <p className="text-muted">{isOrg ? "Organization" : namespace.slug}</p>
        </div>
      </aside>
      <div className="min-w-0">
        <h2 className="mb-3 text-base font-semibold">
          Repositories <span className="font-normal text-muted">{repos.length}</span>
        </h2>
        {repos.length > 0 ? <RepoList repos={repos} showNamespace={false} /> : <EmptyState title="No repositories you can see" />}
      </div>
    </div>
  );
}
