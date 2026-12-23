import { useState } from "react";
import { Button, inputClasses, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { normalizeChannelName } from "~/features/channels/channel-name";
import { useTRPC } from "~/platform/trpc-client";

export function NewChannelDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const clean = normalizeChannelName(name);
  const create = useMutation(
    trpc.channels.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.channels.pathFilter());
        onClose();
        await navigate({ to: "/c/$channelId", params: { channelId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="New channel" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (clean) create.mutate({ name: clean, topic });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <TextField
            label="Name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="design-review"
            maxLength={80}
          />
          <p className="text-fg-subtle text-caption h-5">
            {clean && clean !== name ? `Saved as #${clean}` : ""}
          </p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Topic</span>
          <input
            className={`${inputClasses} h-10`}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="What the channel is for"
            maxLength={250}
          />
        </label>
        <p className="text-fg-muted text-caption">
          Everyone in the workspace can find and join the channel.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!clean}
            loading={create.isPending}
          >
            Create channel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
