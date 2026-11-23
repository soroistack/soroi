import type { Workspace } from "../app/types";
import { Badge } from "../ui/Badge";
import { buttonClasses } from "../ui/buttonClasses";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";

export function WorkspacesSection({ workspaces }: { workspaces: Workspace[] }) {
  return (
    <section>
      <SectionHeader
        title="Workspaces"
        description="Your personal workspace and the team workspaces you belong to."
        action={
          <Link href="/new/workspace" className={buttonClasses("primary", "sm")}>
            New workspace
          </Link>
        }
      />
      <ul className={`${panel} divide-y divide-line overflow-hidden`}>
        {workspaces.map((w) => (
          <li key={w.slug}>
            <Link href={`/${w.slug}`} className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-raised/50 focus:bg-raised/50 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{w.personal ? "Personal" : w.name}</span>
                <span className="block font-mono text-xs text-fg-subtle">{w.slug}</span>
              </span>
              <Badge tone={w.role === "owner" ? "accent" : "neutral"}>{w.personal ? "Personal" : w.role === "owner" ? "Owner" : "Member"}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
