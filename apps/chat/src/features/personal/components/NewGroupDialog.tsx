import { useState } from "react";
import { Button, Modal, TextField, useRetryId } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ContactPicker } from "~/features/personal/components/ContactPicker";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

export function NewGroupDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { refresh, onError } = usePersonalChange();
  const retry = useRetryId();
  const [name, setName] = useState("");
  const [userIds, setUserIds] = useState<string[]>([]);
  const create = useMutation(
    trpc.personal.groups.create.mutationOptions({
      onSuccess: async ({ channelId }) => {
        await refresh();
        onClose();
        await navigate({
          to: "/personal/$channelId",
          params: { channelId },
        });
      },
      onError,
    }),
  );
  return (
    <Modal title="New group" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({
            id: retry.idFor([name, userIds]),
            name,
            userIds,
          });
        }}
      >
        <TextField
          label="Name"
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          placeholder="Summer house"
        />
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">People</p>
          <ContactPicker picked={userIds} onChange={setUserIds} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="text-fg-subtle text-caption">
            They join when they accept your invite.
          </p>
          <Button
            type="submit"
            variant="primary"
            disabled={!name.trim() || !userIds.length}
            loading={create.isPending}
          >
            Make group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
