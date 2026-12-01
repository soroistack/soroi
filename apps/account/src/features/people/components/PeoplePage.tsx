import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { MailPlus } from "lucide-react";
import { toast } from "sonner";
import { InviteForm } from "~/features/people/components/InviteForm";
import { MemberRow } from "~/features/people/components/MemberRow";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formatTime } from "~/ui/format-time";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";

export function PeoplePage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });
  const { data } = useSuspenseQuery(trpc.people.list.queryOptions());
  const revokeInvite = useMutation(
    trpc.people.revokeInvite.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Page>
      <PageHeader
        title="People"
        description={`Everyone in ${session.workspace?.name ?? "this workspace"}. A change here applies in every Soroi app at once.`}
      />
      {data.isAdmin ? (
        <Section
          title="Invite someone"
          description={
            session.emailEnabled
              ? "They get an e-mail with a link. Admins can invite and remove people."
              : "Invites are not open yet, because e-mail is not set up here."
          }
        >
          {session.emailEnabled ? (
            <div className="px-4 py-4 sm:px-5">
              <InviteForm />
            </div>
          ) : null}
        </Section>
      ) : null}
      <Section
        title={`${data.members.length} ${data.members.length === 1 ? "member" : "members"}`}
      >
        <ul className="divide-line flex flex-col divide-y">
          {data.members.map((member) => (
            <MemberRow
              key={member.user.id}
              member={member}
              isMe={member.user.id === data.meId}
              canManage={data.isAdmin}
            />
          ))}
        </ul>
      </Section>
      {data.invites.length > 0 ? (
        <Section
          title="Waiting to join"
          description="Invites expire after 7 days."
        >
          <ul className="divide-line flex flex-col divide-y">
            {data.invites.map((invite) => (
              <li
                key={invite.email}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5"
              >
                <span className="bg-raised text-fg-subtle grid size-8 shrink-0 place-items-center rounded-full">
                  <MailPlus className="size-4" />
                </span>
                <div className="flex min-w-0 flex-1 basis-40 flex-col">
                  <span className="truncate text-sm font-medium">
                    {invite.email}
                  </span>
                  <span className="text-fg-subtle text-caption">
                    Invited as {invite.role}, until{" "}
                    {formatTime(invite.expiresAt)}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={
                    revokeInvite.isPending &&
                    revokeInvite.variables.email === invite.email
                  }
                  onClick={() => revokeInvite.mutate({ email: invite.email })}
                >
                  Cancel invite
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </Page>
  );
}
