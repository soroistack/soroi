import { useState } from "react";
import { Button, PageHeader } from "@soroi/ui";
import { Users } from "lucide-react";
import { AskByEmail } from "~/features/personal/components/AskByEmail";
import { BlockedPeople } from "~/features/personal/components/BlockedPeople";
import { ChatLinks } from "~/features/personal/components/ChatLinks";
import { InviteLink } from "~/features/personal/components/InviteLink";
import { NewGroupDialog } from "~/features/personal/components/NewGroupDialog";
import { ReceivedRequests } from "~/features/personal/components/ReceivedRequests";
import { SentRequests } from "~/features/personal/components/SentRequests";
import { useSession } from "~/features/session/components/use-session";
import { accountUrl } from "~/platform/account-links";

export function PersonalHome() {
  const { workspace } = useSession();
  const [grouping, setGrouping] = useState(false);
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 py-8 sm:px-6">
        <PageHeader
          title="Personal chats"
          description="For friends and family. Nothing here shows in a workspace, to its admins or to your agents."
        />
        <ReceivedRequests />
        <nav className="-mx-2.5 flex flex-col md:hidden" aria-label="Chats">
          <ChatLinks />
        </nav>
        <Button
          className="-mt-6 self-start md:hidden"
          onClick={() => setGrouping(true)}
        >
          <Users />
          New group
        </Button>
        <AskByEmail />
        <InviteLink />
        <SentRequests />
        <BlockedPeople />
        {workspace ? null : (
          <p className="text-fg-muted text-sm">
            To chat with a team,{" "}
            <a
              href={accountUrl("/welcome")}
              className="text-accent font-medium hover:underline"
            >
              make a workspace
            </a>
            .
          </p>
        )}
      </div>
      {grouping ? <NewGroupDialog onClose={() => setGrouping(false)} /> : null}
    </div>
  );
}
