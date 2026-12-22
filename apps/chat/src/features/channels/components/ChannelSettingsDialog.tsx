import type { ChannelData } from "~/features/channels/components/use-channel";
import { useState } from "react";
import {
  Button,
  ConfirmButton,
  inputClasses,
  Modal,
  TextField,
} from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { BridgesSection } from "~/features/bridges/components/BridgesSection";
import { normalizeChannelName } from "~/features/channels/channel-name";
import { useMembers } from "~/features/members/components/use-members";
import { WebhooksSection } from "~/features/webhooks/components/WebhooksSection";
import { useTRPC } from "~/platform/trpc-client";

export function ChannelSettingsDialog({
  channel,
  onClose,
}: {
  channel: ChannelData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { nameOf } = useMembers();
  const [name, setName] = useState(channel.name ?? "");
  const [topic, setTopic] = useState(channel.topic);
  const clean = normalizeChannelName(name);
  const refresh = () =>
    queryClient.invalidateQueries(trpc.channels.pathFilter());
  const onError = (error: { message: string }) => toast.error(error.message);
  const update = useMutation(
    trpc.channels.update.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onClose();
      },
      onError,
    }),
  );
  const leave = useMutation(
    trpc.channels.leave.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onClose();
        await navigate({ to: "/" });
      },
      onError,
    }),
  );
  const changed = clean !== channel.name || topic.trim() !== channel.topic;

  return (
    <Modal
      title={`#${channel.name}`}
      onClose={onClose}
      wide={channel.canManage}
    >
      {channel.canManage ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (clean && changed)
              update.mutate({ channelId: channel.id, name: clean, topic });
          }}
        >
          <TextField
            label="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Topic</span>
            <input
              className={`${inputClasses} h-10`}
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              maxLength={250}
            />
          </label>
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={!clean || !changed}
              loading={update.isPending}
            >
              Save
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-sm">{channel.topic || "No topic."}</p>
          <p className="text-fg-subtle text-caption">
            Made by {nameOf(channel.createdBy)}. Only they, owners and admins
            can change it.
          </p>
        </div>
      )}
      <div className="bg-raised/60 rounded-control flex flex-col gap-3 p-4">
        {channel.isDefault ? (
          <p className="text-fg-muted text-sm">
            Everyone in the workspace is in #{channel.name}. It cannot be left
            or archived.
          </p>
        ) : (
          <>
            {channel.joined && !channel.archivedAt ? (
              <div className="flex items-center justify-between gap-4">
                <p className="text-fg-muted text-sm">
                  Leave to hide the channel from your list.
                </p>
                <Button
                  size="sm"
                  onClick={() => leave.mutate({ channelId: channel.id })}
                  loading={leave.isPending}
                >
                  Leave
                </Button>
              </div>
            ) : null}
            {channel.canManage ? (
              <div className="flex items-center justify-between gap-4">
                <p className="text-fg-muted text-sm">
                  {channel.archivedAt
                    ? "The channel is archived. Nobody can write in it."
                    : "Archive to stop new messages. Everything stays readable."}
                </p>
                {channel.archivedAt ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      update.mutate({ channelId: channel.id, archived: false })
                    }
                  >
                    Unarchive
                  </Button>
                ) : (
                  <ConfirmButton
                    size="sm"
                    confirmLabel="Archive it"
                    onConfirm={() =>
                      update.mutate({ channelId: channel.id, archived: true })
                    }
                  >
                    Archive
                  </ConfirmButton>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>
      <BridgesSection channelId={channel.id} />
      {channel.canManage ? <WebhooksSection channelId={channel.id} /> : null}
    </Modal>
  );
}
