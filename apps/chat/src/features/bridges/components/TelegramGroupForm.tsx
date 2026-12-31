import { Button, buttonVariants } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyButton } from "~/features/webhooks/components/CopyButton";
import { useTRPC } from "~/platform/trpc-client";

export function TelegramGroupForm({ channelId }: { channelId: string }) {
  const trpc = useTRPC();
  const code = useMutation(
    trpc.bridges.telegramCode.mutationOptions({
      onError: (error) => toast.error(error.message),
    }),
  );
  if (!code.data)
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-fg-muted text-caption">
          Make a code, then pick the group in Telegram.
        </p>
        <Button
          size="sm"
          variant="primary"
          loading={code.isPending}
          onClick={() => code.mutate({ channelId })}
        >
          Make a code
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-fg-muted text-caption">
          Open Telegram and pick the group. The channel links by itself.
        </p>
        <a
          href={code.data.url}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ size: "sm", variant: "primary" })}
        >
          Pick a group
        </a>
      </div>
      <p className="text-fg-muted text-caption">
        If the bot is in the group already, send this there. It works once, for
        30 minutes.
      </p>
      <div className="flex items-center gap-2">
        <code className="text-caption text-fg-muted bg-canvas/60 rounded-control min-w-0 flex-1 truncate px-2 py-1.5 font-mono">
          {code.data.command}
        </code>
        <CopyButton text={code.data.command} label="Copy the command" />
      </div>
    </div>
  );
}
