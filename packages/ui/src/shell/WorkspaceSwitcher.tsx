import type { SuiteWorkspace } from "@soroi/suite";
import { useCallback, useRef, useState } from "react";
import { appUrl } from "@soroi/suite";

import type { WorkspaceItemNoun } from "./workspace-items";
import { useDismiss } from "./use-dismiss";
import { busiestOtherWorkspace, workspaceWithItems } from "./workspace-items";
import { WorkspaceElsewhere } from "./WorkspaceElsewhere";
import { WorkspaceOption } from "./WorkspaceOption";

// The same workspace menu in every Soroi app. Switching changes the active workspace of the
// shared session, so every app follows; the page reloads because all page data depends on it.
// `reloadTo` opens the path it gives for the picked workspace instead, for apps whose pages belong to one.
export function WorkspaceSwitcher({
  workspaces,
  currentId,
  domain,
  onSwitch,
  reloadTo,
  itemNoun,
  alertElsewhere,
}: {
  workspaces: SuiteWorkspace[];
  currentId: string | null;
  domain: string;
  onSwitch: (workspaceId: string) => Promise<unknown>;
  reloadTo?: string | ((workspaceId: string) => string);
  itemNoun?: WorkspaceItemNoun;
  alertElsewhere?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const current = workspaces.find((workspace) => workspace.id === currentId);
  const elsewhere = !itemNoun
    ? null
    : alertElsewhere
      ? busiestOtherWorkspace(workspaces, currentId)
      : workspaceWithItems(workspaces, currentId);

  useDismiss(open, root, close);

  async function pick(workspaceId: string) {
    setOpen(false);
    if (workspaceId === currentId) return;
    setBusy(true);
    setFailed(false);
    const result = await onSwitch(workspaceId).catch(() => ({ ok: false }));
    // @soroi/auth returns { ok: false } instead of throwing when the switch is refused.
    if (
      typeof result === "object" &&
      result !== null &&
      "ok" in result &&
      result.ok === false
    ) {
      setBusy(false);
      setFailed(true);
      return;
    }
    if (!reloadTo) window.location.reload();
    else
      window.location.assign(
        typeof reloadTo === "string" ? reloadTo : reloadTo(workspaceId),
      );
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <div ref={root} className="relative max-w-52 min-w-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={busy}
          onClick={() => setOpen((value) => !value)}
          className="text-fg hover:bg-raised/70 rounded-control aria-expanded:bg-raised flex max-w-full cursor-pointer items-center gap-1.5 px-2 py-1 text-sm font-medium disabled:opacity-60"
        >
          <span className="truncate">
            {failed ? "Could not switch" : (current?.name ?? "Workspace")}
          </span>
          {alertElsewhere && elsewhere ? (
            <span className="bg-accent size-2 shrink-0 rounded-full">
              <span className="sr-only">
                {itemNoun?.other} in other workspaces
              </span>
            </span>
          ) : null}
          <svg
            viewBox="0 0 16 16"
            aria-hidden
            className="text-fg-subtle size-3.5 shrink-0"
          >
            <path
              d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {open ? (
          <div
            role="menu"
            className="border-line-strong bg-surface shadow-menu animate-pop-in rounded-panel absolute top-full left-0 z-50 mt-1.5 w-64 origin-top-left border p-1.5"
          >
            <p className="text-fg-subtle px-2.5 pt-1 pb-1.5 text-xs">
              Workspaces
            </p>
            <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
              {workspaces.map((workspace) => (
                <WorkspaceOption
                  key={workspace.id}
                  workspace={workspace}
                  current={workspace.id === currentId}
                  itemNoun={itemNoun}
                  onPick={() => void pick(workspace.id)}
                />
              ))}
            </ul>
            <div className="bg-line mx-1 my-1.5 h-px" />
            <a
              role="menuitem"
              href={appUrl("account", domain, "/people")}
              className="text-fg-muted hover:bg-raised hover:text-fg block rounded-lg px-2.5 py-2 text-sm"
            >
              Manage people
            </a>
            <a
              role="menuitem"
              href={appUrl("account", domain, "/billing")}
              className="text-fg-muted hover:bg-raised hover:text-fg block rounded-lg px-2.5 py-2 text-sm transition-colors"
            >
              Billing
            </a>
            <a
              role="menuitem"
              href={appUrl("account", domain, "/welcome")}
              className="text-fg-muted hover:bg-raised hover:text-fg block rounded-lg px-2.5 py-2 text-sm"
            >
              New workspace
            </a>
          </div>
        ) : null}
      </div>
      {elsewhere && itemNoun && !busy ? (
        <WorkspaceElsewhere
          workspace={elsewhere}
          itemNoun={itemNoun}
          onPick={() => void pick(elsewhere.id)}
        />
      ) : null}
    </div>
  );
}
