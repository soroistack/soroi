import type { BridgeSetup } from "~/features/bridges/server/service";
import { useState } from "react";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SERVICE_NAMES } from "~/features/bridges/bridge-services";
import { TelegramBotForm } from "~/features/bridges/components/TelegramBotForm";
import { TelegramGroupForm } from "~/features/bridges/components/TelegramGroupForm";
import { useTRPC } from "~/platform/trpc-client";

export function BridgeItem({
  channelId,
  item,
}: {
  channelId: string;
  item: BridgeSetup;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { service, bot, link } = item;
  const label = SERVICE_NAMES[service];
  const options = {
    onSuccess: async () => {
      setOpen(false);
      await queryClient.invalidateQueries(trpc.bridges.pathFilter());
    },
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const unlink = useMutation(trpc.bridges.unlink.mutationOptions(options));
  const removeBot = useMutation(
    trpc.bridges.removeBot.mutationOptions(options),
  );
  const problem = link?.lastError ?? bot?.lastError;

  return (
    <li className="bg-raised/60 rounded-control flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm">
          <span className="font-semibold">{label}</span>
          <span className="text-fg-subtle text-caption">
            {" "}
            {link
              ? `· linked to ${link.name}`
              : bot?.name
                ? `· ${bot.name}, not linked here`
                : "· not set up"}
          </span>
        </p>
        {link ? (
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Disconnect it"
            loading={unlink.isPending}
            onConfirm={() => unlink.mutate({ id: link.id })}
          >
            Disconnect
          </ConfirmButton>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "Close" : bot?.name ? "Link" : "Set up"}
          </Button>
        )}
      </div>
      {problem ? (
        <p role="status" className="text-danger text-caption">
          {problem}
        </p>
      ) : null}
      {open && !link ? (
        <>
          {bot?.name ? (
            <TelegramGroupForm channelId={channelId} />
          ) : (
            <TelegramBotForm />
          )}
          {bot ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-fg-subtle text-caption">
                Remove the bot to disconnect all its channels and delete its
                keys.
              </p>
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="Remove it"
                loading={removeBot.isPending}
                onConfirm={() => removeBot.mutate({ service })}
              >
                Remove bot
              </ConfirmButton>
            </div>
          ) : null}
        </>
      ) : null}
    </li>
  );
}
