import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MemberRow } from "~/features/people/components/MemberRow";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

export function PeoplePage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.people.list.queryOptions());

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="People"
        description="Members of the workspace. Joining gives no secrets: each project grants access on its own."
        actions={
          data.isAdmin ? (
            <a
              href={accountUrl("/people")}
              className="text-fg-muted hover:text-fg text-sm underline"
            >
              Invite and manage in Account
            </a>
          ) : null
        }
      />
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
    </main>
  );
}
