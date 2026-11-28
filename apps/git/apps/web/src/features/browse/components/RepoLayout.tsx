import type { ReactNode } from "react";
import type { RepoHeader as RepoHeaderData } from "~/features/browse/browse";
import type { RepoSection } from "~/features/browse/components/RepoTabs";
import { RepoHeader } from "~/features/browse/components/RepoHeader";
import { RepoTabs } from "~/features/browse/components/RepoTabs";

interface Props {
  repo: RepoHeaderData;
  section: RepoSection;
  refName: string;
  children: ReactNode;
}

export function RepoLayout({ repo, section, refName, children }: Props) {
  return (
    <div>
      <RepoHeader repo={repo} />
      <RepoTabs repo={repo} section={section} refName={refName} />
      <div className="mt-6">{children}</div>
    </div>
  );
}
