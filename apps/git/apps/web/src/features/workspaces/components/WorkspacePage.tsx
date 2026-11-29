import type { Tab } from "~/ui/TabBar";
import { useSuspenseQuery } from "@tanstack/react-query";
import { RepoList } from "~/features/repos/components/RepoList";
import { SoroiManagedNote } from "~/features/workspaces/components/SoroiManagedNote";
import { WorkspaceMembersSection } from "~/features/workspaces/components/WorkspaceMembersSection";
import { WorkspaceSettingsSection } from "~/features/workspaces/components/WorkspaceSettingsSection";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Link } from "~/ui/Link";
import { TabBar } from "~/ui/TabBar";

// A workspace page: a team workspace, or a user's personal one. Visitors see only repositories.
export function WorkspacePage({
  slug,
  tab: wanted,
}: {
  slug: string;
  tab: string;
}) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.workspaces.page.queryOptions({ slug, tab: wanted }),
  );
  const { namespace, repos, tab, role, members, personal, managed } = data;
  const isTeam = namespace.kind === "org";
  const base = `/${namespace.slug}`;
  const tabs: Tab[] = [
    {
      label: "Repositories",
      count: repos.length,
      href: base,
      active: tab === "repos",
    },
  ];
  if (isTeam && role)
    tabs.push({
      label: "Members",
      count: members.length,
      href: `${base}?tab=members`,
      active: tab === "members",
    });
  if (isTeam && role === "owner" && !managed)
    tabs.push({
      label: "Settings",
      href: `${base}?tab=settings`,
      active: tab === "settings",
    });
  const canCreate = (isTeam && !!role) || personal;

  return (
    <div className="grid gap-8 md:grid-cols-[16rem_1fr] md:gap-10">
      <aside className="flex items-center gap-4 md:block">
        {isTeam ? (
          <div className="rounded-panel border-line bg-raised font-display text-fg-muted flex size-20 items-center justify-center border text-3xl font-medium">
            {namespace.slug.slice(0, 1).toUpperCase()}
          </div>
        ) : (
          <Avatar name={namespace.slug} size="lg" />
        )}
        <div className="min-w-0 md:mt-5">
          <h1 className="font-display text-2xl font-medium tracking-tight break-words">
            {namespace.displayName || namespace.slug}
          </h1>
          <p className="text-fg-muted mt-1 font-mono text-sm">
            {personal
              ? "Personal workspace"
              : isTeam
                ? `Workspace ${namespace.slug}`
                : namespace.slug}
          </p>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="mb-5 flex items-end gap-3">
          <TabBar tabs={tabs} className="flex-1" />
          {canCreate && tab === "repos" && (
            <Link
              href={`/new?workspace=${namespace.slug}`}
              className={`${buttonClasses("primary", "sm")} mb-1`}
            >
              New repository
            </Link>
          )}
        </div>
        {tab === "repos" &&
          (repos.length > 0 ? (
            <RepoList repos={repos} showNamespace={false} />
          ) : (
            <EmptyState title="No repositories you can see" icon="book" />
          ))}
        {tab === "members" && (
          <>
            <WorkspaceMembersSection
              slug={namespace.slug}
              members={members}
              canManage={role === "owner" && !managed}
            />
            {managed && <SoroiManagedNote />}
          </>
        )}
        {tab === "settings" && (
          <WorkspaceSettingsSection
            slug={namespace.slug}
            name={namespace.displayName}
            repoCount={repos.length}
          />
        )}
      </div>
    </div>
  );
}
