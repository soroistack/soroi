import type { ChannelKind } from "~/features/channels/channel-kinds";
import { Button, Modal } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CHANNEL_NAMES } from "~/features/channels/channel-kinds";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { useTRPC } from "~/platform/trpc-client";

// Opens after the Facebook login with the accounts the admin shared there.
export function PickAccountDialog({
  kind,
  onClose,
}: {
  kind: Exclude<ChannelKind, "whatsapp">;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const accounts = useQuery(
    trpc.channels.loginAccounts.queryOptions(undefined, { retry: false }),
  );
  const connect = useMutation(
    trpc.channels.connect.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.channels.list.pathFilter());
        toast.success(`Connected. New messages show in the inbox.`);
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title={`Connect ${CHANNEL_NAMES[kind]}`} onClose={onClose}>
      {kind === "instagram" ? (
        <p className="text-fg-muted text-sm">
          Instagram gives messages only after one switch in its phone app:
          Settings, Messages and story replies, Message controls, Connected
          Tools, Allow Access to Messages.
        </p>
      ) : null}
      {accounts.isPending ? (
        <p className="text-fg-muted text-sm">Asking Facebook...</p>
      ) : accounts.isError ? (
        <p className="text-fg-muted text-sm">{accounts.error.message}</p>
      ) : accounts.data.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {kind === "instagram"
            ? "None of the Pages you shared has an Instagram account. Link a professional Instagram account to your Page first, then connect again."
            : "Facebook shared no Page with Soroi. Connect again and pick your Page in the Facebook window."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {accounts.data.map((item) => (
            <li
              key={item.externalId}
              className="bg-raised/60 rounded-control flex items-center gap-3 px-3 py-2.5"
            >
              <ChannelIcon channel={kind} className="text-fg-muted size-5" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.name}</p>
                {item.handle ? (
                  <p className="text-fg-muted text-caption truncate">
                    {item.handle}
                  </p>
                ) : null}
              </div>
              <Button
                size="sm"
                variant="primary"
                loading={
                  connect.isPending &&
                  connect.variables.externalId === item.externalId
                }
                disabled={connect.isPending}
                onClick={() => connect.mutate({ externalId: item.externalId })}
              >
                Connect
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
