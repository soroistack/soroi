import type { SuiteWorkspace } from "@soroi/suite";
import { ArrowRight } from "lucide-react";

import type { WorkspaceItemNoun } from "./workspace-items";
import { fillUiText, useUiText } from "../text/ui-text";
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
  const text = useUiText();
  const [before, after = ""] = fillUiText(text.itemsInWorkspace, {
    items: workspaceItemLabel(workspace.itemCount ?? 0, itemNoun),
  }).split("{name}");
  return (
    <button
      type="button"
      onClick={onPick}
      title={fillUiText(text.switchToWorkspace, { name: workspace.name })}
      className="text-fg-muted hover:bg-raised/70 hover:text-fg rounded-control hidden min-w-0 cursor-pointer items-center gap-1.5 px-2 py-1 text-sm lg:flex"
    >
      <span className="truncate">
        {before}
        <span className="text-fg font-medium">{workspace.name}</span>
        {after}
      </span>
      <ArrowRight className="size-3.5 shrink-0" aria-hidden />
    </button>
  );
}
