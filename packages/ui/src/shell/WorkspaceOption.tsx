import type { SuiteWorkspace } from "@soroi/suite";

export function WorkspaceOption({
  workspace,
  current,
  onPick,
}: {
  workspace: SuiteWorkspace;
  current: boolean;
  onPick: () => void;
}) {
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
        <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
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
