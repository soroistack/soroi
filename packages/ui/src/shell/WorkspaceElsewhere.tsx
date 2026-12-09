import type { SuiteWorkspace } from "@soroi/suite";
import { ArrowRight } from "lucide-react";

import type { WorkspaceItemNoun } from "./workspace-items";
import { workspaceItemLabel } from "./workspace-items";

export function WorkspaceElsewhere({
  workspace,
  itemNoun,
  onPick,
}: {
  workspace: SuiteWorkspace;
  itemNoun: WorkspaceItemNoun;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      title={`Switch to ${workspace.name}`}
      className="text-fg-muted hover:bg-raised/70 hover:text-fg rounded-control hidden min-w-0 cursor-pointer items-center gap-1.5 px-2 py-1 text-sm lg:flex"
    >
      <span className="truncate">
        {workspaceItemLabel(workspace.itemCount ?? 0, itemNoun)} in{" "}
        <span className="text-fg font-medium">{workspace.name}</span>
      </span>
      <ArrowRight className="size-3.5 shrink-0" aria-hidden />
    </button>
  );
}
