import { useState } from "react";
import { Button, ConfirmButton, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { InvitePanel } from "~/features/groups/components/InvitePanel";
import { PersonAvatar } from "~/features/members/components/PersonAvatar";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/groups/$groupId");

export function GroupPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { groupId } = route.useParams();
  const { data: group } = useSuspenseQuery(
    trpc.groups.get.queryOptions({ groupId }),
  );
  const { data: people } = useSuspenseQuery(trpc.groups.people.queryOptions());
  const [name, setName] = useState(group.name);
  const isOwner = group.role === "owner";
  const inGroup = new Set(group.members.map((row) => row.userId));
  const addable = people.filter((person) => !inGroup.has(person.userId));

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.groups.get.queryFilter({ groupId })),
      queryClient.invalidateQueries(trpc.groups.list.queryFilter()),
    ]);
  const onError = (error: { message: string }) => toast.error(error.message);
  const rename = useMutation(
    trpc.groups.rename.mutationOptions({
      onSuccess: async () => {
        toast.success("Group renamed.");
        await refresh();
      },
      onError,
    }),
  );
  const add = useMutation(
    trpc.groups.addMember.mutationOptions({ onSuccess: refresh, onError }),
  );
  const remove = useMutation(
    trpc.groups.removeMember.mutationOptions({ onSuccess: refresh, onError }),
  );
  const resend = useMutation(
    trpc.groups.resendInvite.mutationOptions({
      onSuccess: () => toast.success("Invite sent again."),
      onError,
    }),
  );
  const leaveOrDelete = {
    onSuccess: async () => {
      await queryClient.invalidateQueries(trpc.groups.list.queryFilter());
      await queryClient.invalidateQueries(trpc.posts.feed.pathFilter());
      void navigate({ to: "/groups" });
    },
    onError,
  };
  const leave = useMutation(trpc.groups.leave.mutationOptions(leaveOrDelete));
  const destroy = useMutation(
    trpc.groups.delete.mutationOptions(leaveOrDelete),
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/groups"
            className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 text-sm"
          >
            <ArrowLeft className="size-4" />
            Groups
          </Link>
          <Link
            to="/"
            search={{ group: group.id }}
            className="text-accent text-sm font-medium hover:underline"
          >
            Open the feed
          </Link>
        </div>
        {isOwner ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              rename.mutate({ groupId, name });
            }}
          >
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              aria-label="Group name"
              className={`${inputClasses} font-display h-12 border-transparent bg-transparent px-1 text-xl font-medium tracking-tight`}
            />
            {name.trim() && name !== group.name ? (
              <Button type="submit" disabled={rename.isPending}>
                Save
              </Button>
            ) : null}
          </form>
        ) : (
          <h1 className="font-display px-1 text-xl font-medium tracking-tight">
            {group.name}
          </h1>
        )}

        <section className="rounded-panel bg-surface flex flex-col gap-3 p-5">
          <h2 className="font-display text-base font-medium tracking-tight">
            {group.members.length} member{group.members.length === 1 ? "" : "s"}
          </h2>
          <ul className="flex flex-col">
            {group.members.map((row) => (
              <li key={row.id} className="flex h-12 items-center gap-3">
                <PersonAvatar person={{ id: row.userId, name: row.name }} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {row.name}
                  {row.isYou ? (
                    <span className="text-fg-subtle"> (you)</span>
                  ) : null}
                </span>
                {row.role === "owner" ? (
                  <span className="text-fg-subtle text-caption">Owner</span>
                ) : null}
                {isOwner && !row.isYou ? (
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onConfirm={() => remove.mutate({ memberId: row.id })}
                    confirmLabel={`Remove ${row.name}`}
                  >
                    Remove
                  </ConfirmButton>
                ) : null}
              </li>
            ))}
            {group.invites.map((row) => (
              <li key={row.id} className="flex h-12 items-center gap-3">
                <span className="bg-raised text-fg-subtle text-2xs grid size-7 place-items-center rounded-full">
                  @
                </span>
                <span className="text-fg-muted min-w-0 flex-1 truncate text-sm">
                  {row.email}
                  <span className="text-fg-subtle"> · invited</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={resend.isPending}
                  onClick={() => resend.mutate({ memberId: row.id })}
                >
                  Send again
                </Button>
                {row.canCancel ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate({ memberId: row.id })}
                  >
                    Cancel
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {addable.length ? (
            <div className="flex flex-col gap-2 pt-2">
              <span className="text-fg-subtle text-caption">
                People you know
              </span>
              <div className="flex flex-wrap gap-1.5">
                {addable.map((person) => (
                  <button
                    key={person.userId}
                    type="button"
                    disabled={add.isPending}
                    onClick={() =>
                      add.mutate({ groupId, userId: person.userId })
                    }
                    className="rounded-control bg-raised/70 hover:bg-raised text-fg-muted hover:text-fg flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-sm transition-colors"
                  >
                    <Plus className="size-3.5" />
                    {person.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <InvitePanel group={group} />

        <section className="rounded-panel bg-surface flex flex-wrap items-center gap-3 p-5">
          <p className="text-fg-muted min-w-0 flex-1 text-sm">
            {isOwner
              ? "If you leave, the member who joined first becomes the owner."
              : "Leaving takes the group's posts out of your feed."}
          </p>
          <ConfirmButton
            size="sm"
            disabled={leave.isPending}
            onConfirm={() => leave.mutate({ groupId })}
            confirmLabel="Leave for sure"
          >
            Leave group
          </ConfirmButton>
          {isOwner ? (
            <ConfirmButton
              variant="danger"
              size="sm"
              disabled={destroy.isPending}
              onConfirm={() => destroy.mutate({ groupId })}
              confirmLabel="Delete for everyone"
            >
              Delete group
            </ConfirmButton>
          ) : null}
        </section>
      </div>
    </div>
  );
}
