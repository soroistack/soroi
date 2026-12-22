import type { ListedService } from "~/features/bridges/bridge-services";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SERVICE_NAMES } from "~/features/bridges/bridge-services";
import { useTRPC } from "~/platform/trpc-client";

export function OutsideChannelForm({
  channelId,
  service,
}: {
  channelId: string;
  service: ListedService;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState("");
  const channels = useQuery(
    trpc.bridges.channels.queryOptions(
      { service },
      // The list changes in the other tab, when the bot gets into a server or a channel.
      { staleTime: 0, refetchOnWindowFocus: "always", retry: false },
    ),
  );
  const link = useMutation(
    trpc.bridges.link.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.bridges.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  const label = SERVICE_NAMES[service];
  if (channels.error)
    return (
      <p role="alert" className="text-danger text-caption">
        {channels.error.message}
      </p>
    );
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (picked) link.mutate({ channelId, service, externalId: picked });
      }}
    >
      <label className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-caption font-medium">{label} channel</span>
        <select
          className={`${inputClasses} h-10`}
          value={picked}
          disabled={!channels.data?.length}
          onChange={(event) => setPicked(event.target.value)}
        >
          <option value="" className="bg-raised text-fg">
            {channels.isPending
              ? "Loading channels"
              : channels.data?.length
                ? "Pick a channel"
                : "The bot sees no free channel yet"}
          </option>
          {channels.data?.map((item) => (
            <option key={item.id} value={item.id} className="bg-raised text-fg">
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <Button
        type="submit"
        variant="primary"
        disabled={!picked}
        loading={link.isPending}
      >
        Link
      </Button>
    </form>
  );
}
