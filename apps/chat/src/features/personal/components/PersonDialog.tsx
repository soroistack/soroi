import type { ChannelData } from "~/features/channels/components/use-channel";
import { ConfirmButton, Modal } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMembers } from "~/features/members/components/use-members";
import { BlockedBar } from "~/features/personal/components/BlockedBar";
import { ChatAvatar } from "~/features/personal/components/ChatAvatar";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

export function PersonDialog({
  chat,
  onClose,
}: {
  chat: ChannelData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { nameOf } = useMembers();
  const { refresh, onError } = usePersonalChange();
  const userId = chat.people[0]!;
  const block = useMutation(
    trpc.personal.blocks.add.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/personal" });
        await refresh();
      },
      onError,
    }),
  );
  return (
    <Modal title="Contact" onClose={onClose}>
      <div className="flex flex-col items-center gap-3 py-2">
        <ChatAvatar chat={chat} className="size-20 text-2xl" />
        <p className="font-display text-lg font-medium tracking-tight">
          {nameOf(userId)}
        </p>
      </div>
      {chat.blocked === "mine" ? (
        <BlockedBar channel={chat} />
      ) : (
        <div className="bg-raised/60 rounded-control flex items-center justify-between gap-4 p-4">
          <p className="text-fg-muted text-sm">
            After a block nobody can write in this chat, and it leaves your
            list. They cannot ask or invite you again. We do not tell them.
          </p>
          <ConfirmButton
            size="sm"
            confirmLabel="Block"
            loading={block.isPending}
            onConfirm={() => block.mutate({ userId })}
          >
            Block
          </ConfirmButton>
        </div>
      )}
    </Modal>
  );
}
