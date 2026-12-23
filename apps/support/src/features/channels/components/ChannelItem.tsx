import type { ChannelView } from "~/features/channels/server/service";
import { buttonVariants, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CHANNEL_NAMES } from "~/features/channels/channel-kinds";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { useTRPC } from "~/platform/trpc-client";

export function ChannelItem({
  item,
  canConnect,
}: {
  item: ChannelView;
  canConnect: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const disconnect = useMutation(
    trpc.channels.disconnect.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.channels.list.pathFilter());
        toast.success(`${item.name} is disconnected.`);
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <li className="bg-raised/60 rounded-control flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <ChannelIcon channel={item.kind} className="text-fg-muted size-5" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="text-fg-muted text-caption truncate">
          {CHANNEL_NAMES[item.kind]}
          {item.handle ? `, ${item.handle}` : ""}
        </p>
        {item.problem ? (
          <p className="text-danger text-caption">{item.problem}</p>
        ) : null}
      </div>
      {canConnect ? (
        <div className="flex items-center gap-2">
          {item.problem ? (
            <a
              href={
                item.kind === "whatsapp"
                  ? "/settings?connect=whatsapp"
                  : `/api/meta/connect?channel=${item.kind}`
              }
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Connect again
            </a>
          ) : null}
          <ConfirmButton
            size="sm"
            variant="ghost"
            loading={disconnect.isPending}
            confirmLabel="Disconnect it"
            onConfirm={() => disconnect.mutate({ id: item.id })}
          >
            Disconnect
          </ConfirmButton>
        </div>
      ) : null}
    </li>
  );
}
