import type { ReactNode } from "react";
import type { RepoContext } from "../app/types";
import { Breadcrumbs } from "./Breadcrumbs";
import { RefButton } from "./RefButton";

export function PathBar({ repo, path, actions }: { repo: RepoContext; path: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <RefButton repo={repo} />
      <Breadcrumbs repo={repo} path={path} />
      {actions && <div className="ml-auto flex items-center gap-0.5 rounded-control border border-line bg-raised/40 p-0.5">{actions}</div>}
    </div>
  );
}
