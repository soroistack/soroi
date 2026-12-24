import { useState } from "react";
import { Modal } from "@soroi/ui";
import { Users } from "lucide-react";
import { AskByEmail } from "~/features/personal/components/AskByEmail";
import { BlockedPeople } from "~/features/personal/components/BlockedPeople";
import { InviteLink } from "~/features/personal/components/InviteLink";
import { NewGroupDialog } from "~/features/personal/components/NewGroupDialog";
import { SentRequests } from "~/features/personal/components/SentRequests";

export function NewChatDialog({ onClose }: { onClose: () => void }) {
  const [grouping, setGrouping] = useState(false);
  if (grouping) return <NewGroupDialog onClose={onClose} />;
  return (
    <Modal title="New chat" onClose={onClose}>
      <button
        type="button"
        onClick={() => setGrouping(true)}
        className="rounded-control hover:bg-raised -mx-2 flex cursor-pointer items-center gap-3 px-2 py-2 text-left font-medium transition-colors"
      >
        <span className="bg-accent/15 text-accent grid size-10 place-items-center rounded-full">
          <Users className="size-5" />
        </span>
        New group
      </button>
      <AskByEmail onDone={onClose} />
      <InviteLink />
      <SentRequests />
      <BlockedPeople />
    </Modal>
  );
}
