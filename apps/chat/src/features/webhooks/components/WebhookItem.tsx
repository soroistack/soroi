import type { WebhookView } from "~/features/webhooks/server/service";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyButton } from "~/features/webhooks/components/CopyButton";
import { useTRPC } from "~/platform/trpc-client";

export function WebhookItem({ hook }: { hook: WebhookView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries(trpc.webhooks.list.pathFilter());
  const test = useMutation(
    trpc.webhooks.test.mutationOptions({
      onSuccess: async (result) => {
        await refresh();
        if (result.ok) toast.success(result.message);
        else toast.error(result.message);
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.webhooks.delete.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const incoming = hook.kind === "incoming";

  return (
    <li className="bg-raised/60 rounded-control flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm">
          <span className="font-semibold">{hook.name}</span>
          <span className="text-fg-subtle text-caption">
            {" "}
            · {incoming ? "Incoming" : "Outgoing"}
          </span>
        </p>
        <div className="flex shrink-0 gap-1">
          <Button
            size="sm"
            variant="ghost"
            loading={test.isPending}
            onClick={() => test.mutate({ id: hook.id })}
          >
            Test
          </Button>
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete it"
            onConfirm={() => remove.mutate({ id: hook.id })}
          >
            Delete
          </ConfirmButton>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <code className="text-caption text-fg-muted bg-canvas/60 rounded-control min-w-0 flex-1 truncate px-2 py-1.5 font-mono">
          {hook.url}
        </code>
        {incoming ? <CopyButton text={hook.url} label="Copy the URL" /> : null}
      </div>
      {hook.signingSecret ? (
        <div className="flex items-center gap-2">
          <span className="text-caption text-fg-muted min-w-0 flex-1">
            Signing secret for the <code>webhook-signature</code> header
          </span>
          <CopyButton
            text={hook.signingSecret}
            label="Copy the signing secret"
          />
        </div>
      ) : null}
      <p className="text-fg-subtle text-caption">
        {incoming
          ? hook.lastUsedAt
            ? `Last post ${hook.lastUsedAt.toLocaleString()}.`
            : 'POST JSON like {"text": "Hello"} to the URL. Slack payloads work too.'
          : hook.lastStatus
            ? `Last delivery: ${hook.lastStatus}`
            : "Gets a signed POST for every new message in the channel."}
      </p>
    </li>
  );
}
