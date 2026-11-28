import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { InviteForm } from "~/features/people/components/InviteForm";
import { MemberRow } from "~/features/people/components/MemberRow";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formatTime } from "~/ui/format-time";
import { PageHeader } from "~/ui/PageHeader";

export function PeoplePage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.people.list.queryOptions());
  const revokeInvite = useMutation(
    trpc.people.revokeInvite.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="People"
        description="Members of the workspace. Joining gives no secrets: each project grants access on its own."
      />
      {data.isAdmin ? <InviteForm /> : null}
      <ul className="rounded-panel border-line bg-surface shadow-highlight flex flex-col border">
        {data.members.map((member) => (
          <MemberRow
            key={member.user.id}
            member={member}
            isMe={member.user.id === data.meId}
            canManage={data.isAdmin}
          />
        ))}
      </ul>
      {data.invites.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-base font-medium tracking-tight">
            Pending invites
          </h2>
          <ul className="rounded-panel border-line flex flex-col border">
            {data.invites.map((invite) => (
              <li
                key={invite.email}
                className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm last:border-b-0"
              >
                <span className="min-w-0 flex-1 truncate">{invite.email}</span>
                <span className="text-fg-subtle text-caption">
                  {invite.role}, until {formatTime(invite.expiresAt)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => revokeInvite.mutate({ email: invite.email })}
                >
                  Cancel invite
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
