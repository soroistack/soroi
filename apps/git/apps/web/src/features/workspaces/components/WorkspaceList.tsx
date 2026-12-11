import { useActivateWorkspace } from "~/features/workspaces/use-activate-workspace";
import { useWorkspaces } from "~/features/workspaces/use-workspaces";
import { workspaceLabel } from "~/features/workspaces/workspaces";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

export function WorkspaceList() {
  const workspaces = useWorkspaces();
  const activate = useActivateWorkspace();
  return (
    <nav aria-label="Workspaces">
      <p className="text-caption text-fg-muted mb-2 font-medium">Workspaces</p>
      <ul className="space-y-0.5">
        {workspaces.map((w) => (
          <li key={w.slug}>
            <Link
              href={`/${w.slug}`}
              onClick={() => activate(w)}
              className="rounded-control text-fg hover:bg-raised/60 flex h-9 items-center gap-2.5 px-2 text-sm"
            >
              <Avatar name={w.slug} size="sm" />
              <span className="min-w-0 flex-1 truncate">
                {workspaceLabel(w)}
              </span>
              {w.personal && (
                <span className="text-2xs text-fg-subtle">Personal</span>
              )}
            </Link>
          </li>
        ))}
        <li>
          <Link
            href="/new/workspace"
            className="rounded-control text-fg-muted hover:bg-raised/60 hover:text-fg flex h-9 items-center gap-2.5 px-2 text-sm"
          >
            <span className="grid size-6 place-items-center">
              <Icon name="plus" className="size-4" />
            </span>
            New workspace
          </Link>
        </li>
      </ul>
    </nav>
  );
}
