import type { Workspace } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";

export function WorkspaceList({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <nav aria-label="Workspaces">
      <p className="mb-2 text-caption font-medium text-fg-muted">Workspaces</p>
      <ul className="space-y-0.5">
        {workspaces.map((w) => (
          <li key={w.slug}>
            <Link href={`/${w.slug}`} className="flex h-9 items-center gap-2.5 rounded-control px-2 text-sm text-fg hover:bg-raised/60">
              <Avatar name={w.slug} size="sm" />
              <span className="min-w-0 flex-1 truncate">{w.personal ? w.slug : w.name}</span>
              {w.personal && <span className="text-2xs text-fg-subtle">Personal</span>}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/new/workspace" className="flex h-9 items-center gap-2.5 rounded-control px-2 text-sm text-fg-muted hover:bg-raised/60 hover:text-fg">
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
