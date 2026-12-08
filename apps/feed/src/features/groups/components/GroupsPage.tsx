import { Button, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { NewGroupDialog } from "~/features/groups/components/NewGroupDialog";
import { agoPhrase } from "~/features/posts/times";
import { useHydrated } from "~/features/shell/use-hydrated";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/groups/");

export function GroupsPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { new: wantsNew = false } = route.useSearch();
  const creating = useHydrated() && wantsNew;
  const { data: groups, dataUpdatedAt } = useSuspenseQuery(
    trpc.groups.list.queryOptions(),
  );
  // The server's fetch time travels with the data, so both renders show the same text.
  const now = new Date(dataUpdatedAt);
  const setCreating = (value: boolean) =>
    void navigate({ to: "/groups", search: value ? { new: true } : {} });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <PageHeader
          title="Groups"
          description="Each group sees only what is shared to it. Share one post to several groups at once."
          actions={
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus />
              New group
            </Button>
          }
        />
        {groups.length ? (
          <ul className="flex flex-col gap-2">
            {groups.map((group) => (
              <li key={group.id}>
                <Link
                  to="/groups/$groupId"
                  params={{ groupId: group.id }}
                  className="rounded-panel bg-surface hover:bg-raised flex items-center gap-4 px-5 py-4 transition-colors"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{group.name}</span>
                    <span className="text-fg-subtle text-caption">
                      {group.memberCount} member
                      {group.memberCount === 1 ? "" : "s"}
                      {group.lastPostAt
                        ? ` · last post ${agoPhrase(group.lastPostAt, now)}`
                        : " · no posts yet"}
                      {group.role === "owner" ? " · you own it" : ""}
                    </span>
                  </div>
                  <ChevronRight className="text-fg-subtle size-4" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-panel bg-surface/60 text-fg-muted px-6 py-14 text-center text-sm">
            No groups yet. Make one, then send its invite link to your friends.
          </div>
        )}
      </div>
      {creating ? <NewGroupDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
