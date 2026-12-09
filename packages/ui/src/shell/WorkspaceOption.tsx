import type { SuiteWorkspace } from "@soroi/suite";

import type { WorkspaceItemNoun } from "./workspace-items";
import { workspaceItemLabel } from "./workspace-items";

export function WorkspaceOption({
  workspace,
  current,
  itemNoun,
  onPick,
}: {
  workspace: SuiteWorkspace;
  current: boolean;
  itemNoun?: WorkspaceItemNoun;
  onPick: () => void;
}) {
  const count = itemNoun ? workspace.itemCount : null;
  return (
    <li role="none">
      <button
        type="button"
        role="menuitemradio"
        aria-checked={current}
        onClick={onPick}
        className="text-fg hover:bg-raised focus-visible:bg-raised flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none"
      >
        <span className="bg-raised text-fg-muted grid size-6 shrink-0 place-items-center rounded-md text-xs font-medium">
          {workspace.name.charAt(0).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">{workspace.name}</span>
          {itemNoun && count != null ? (
            <span
              className={`truncate text-xs ${count === 0 ? "text-fg-subtle" : "text-fg-muted"}`}
            >
              {workspaceItemLabel(count, itemNoun)}
            </span>
          ) : null}
        </span>
        {workspace.role ? (
          <span className="text-fg-subtle text-xs capitalize">
            {workspace.role}
          </span>
        ) : null}
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className={`size-4 shrink-0 ${current ? "text-fg" : "invisible"}`}
        >
          <path
            d="m3.5 8.5 3 3 6-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </li>
  );
}
