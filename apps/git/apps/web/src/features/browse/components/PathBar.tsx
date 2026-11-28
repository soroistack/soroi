import type { ReactNode } from "react";
import type { RepoView } from "~/features/browse/browse";
import { Breadcrumbs } from "~/features/browse/components/Breadcrumbs";
import { RefSwitcher } from "~/features/browse/components/RefSwitcher";

export function PathBar({
  repo,
  path,
  actions,
}: {
  repo: RepoView;
  path: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <RefSwitcher repo={repo} />
      <Breadcrumbs repo={repo} path={path} />
      {actions && (
        <div className="rounded-control border-line bg-raised/40 ml-auto flex items-center gap-0.5 border p-0.5">
          {actions}
        </div>
      )}
    </div>
  );
}
