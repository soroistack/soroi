import type { WebhookView } from "~/features/webhooks/server/service";
import { useState } from "react";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { WEBHOOK_EVENT_LABELS } from "~/features/webhooks/webhook-events";
import { useTRPC } from "~/platform/trpc-client";
import { CodeField } from "~/ui/CodeField";

function latestText(
  latest: NonNullable<WebhookView["latest"]>,
  moment: (date: Date) => string,
) {
  const event = `${latest.eventType}, ${moment(latest.createdAt)}`;
  if (latest.state === "delivered") return `Last event arrived: ${event}`;
  if (latest.state === "failed")
    return `Gave up on ${event}: ${latest.lastError}`;
  return latest.lastError
    ? `Tries again: ${event}: ${latest.lastError}`
    : `On its way: ${event}`;
}

export function WebhookItem({ hook }: { hook: WebhookView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const moment = useMoment();
  const [shown, setShown] = useState(false);
  const remove = useMutation(
    trpc.webhooks.remove.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.webhooks.pathFilter()),
    }),
  );
  return (
    <li className="bg-surface/70 rounded-panel flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-mono text-sm break-all">{hook.url}</p>
          <p className="text-caption text-fg-muted">
            {hook.events.map((type) => WEBHOOK_EVENT_LABELS[type]).join(", ")}
          </p>
          <p className="text-caption text-fg-muted wrap-break-word">
            {hook.latest ? latestText(hook.latest, moment) : "No events yet"}
          </p>
        </div>
        {hook.secret ? (
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShown(!shown)}
              aria-expanded={shown}
            >
              {shown ? "Hide secret" : "Show secret"}
            </Button>
            <ConfirmButton
              size="sm"
              variant="ghost"
              confirmLabel="Remove webhook"
              loading={remove.isPending}
              onConfirm={() => remove.mutate({ id: hook.id })}
            >
              Remove
            </ConfirmButton>
          </div>
        ) : null}
      </div>
      {shown && hook.secret ? (
        <CodeField label="Signing secret" value={hook.secret} />
      ) : null}
    </li>
  );
}
