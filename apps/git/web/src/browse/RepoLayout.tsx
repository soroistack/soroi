import type { ReactNode } from "react";
import type { Page, RepoContext } from "../app/types";
import { RepoHeader } from "./RepoHeader";
import { RepoTabs } from "./RepoTabs";

export function RepoLayout({ repo, kind, children }: { repo: RepoContext; kind: Page["kind"]; children: ReactNode }) {
  return (
    <div>
      <RepoHeader repo={repo} />
      <RepoTabs repo={repo} kind={kind} />
      <div className="mt-5">{children}</div>
    </div>
  );
}
