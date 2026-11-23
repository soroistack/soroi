import type { ReactNode } from "react";
import { DiffModeToggle } from "./DiffModeToggle";

export function DiffStat({ files, additions, deletions, children }: { files: number; additions: number; deletions: number; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
      <span>
        <span className="font-medium text-fg">{files}</span> {files === 1 ? "file" : "files"} changed
      </span>
      <span className="font-mono text-xs">
        <span className="text-add">+{additions}</span> <span className="text-del">-{deletions}</span>
      </span>
      {children}
      <span className="ml-auto">
        <DiffModeToggle />
      </span>
    </div>
  );
}
