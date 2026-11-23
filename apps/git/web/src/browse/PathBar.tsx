import type { ReactNode } from "react";
import type { RepoContext } from "../app/types";
import { Breadcrumbs } from "./Breadcrumbs";
import { RefButton } from "./RefButton";

export function PathBar({ repo, path, actions }: { repo: RepoContext; path: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <RefButton repo={repo} />
      <Breadcrumbs repo={repo} path={path} />
      {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
    </div>
  );
}
