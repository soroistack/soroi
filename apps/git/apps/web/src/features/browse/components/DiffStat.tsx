import type { ReactNode } from "react";
import { DiffModeToggle } from "~/features/browse/components/DiffModeToggle";

interface Props {
  files: number;
  additions: number;
  deletions: number;
  children?: ReactNode;
}

export function DiffStat({ files, additions, deletions, children }: Props) {
  return (
    <div className="text-fg-muted mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span>
        <span className="text-fg font-medium">{files}</span>{" "}
        {files === 1 ? "file" : "files"} changed
      </span>
      <span className="font-mono text-xs">
        <span className="text-add">+{additions}</span>{" "}
        <span className="text-del">-{deletions}</span>
      </span>
      {children}
      <span className="ml-auto">
        <DiffModeToggle />
      </span>
    </div>
  );
}
