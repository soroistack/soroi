import type { WebhookEvent } from "~/features/webhooks/webhook-events";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  WEBHOOK_EVENT_LABELS,
  WEBHOOK_EVENTS,
} from "~/features/webhooks/webhook-events";
import { useTRPC } from "~/platform/trpc-client";

export function NewWebhookDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<WebhookEvent[]>([
    "delivered",
    "bounced",
    "complained",
  ]);
  const create = useMutation(
    trpc.webhooks.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.webhooks.pathFilter());
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const toggle = (type: WebhookEvent) =>
    setEvents((prev) =>
      prev.includes(type)
        ? prev.filter((item) => item !== type)
        : [...prev, type],
    );

  return (
    <Modal title="New webhook" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ url, events });
        }}
      >
        <TextField
          label="Your app's URL"
          type="url"
          placeholder="https://your-app.com/hooks/send"
          value={url}
          required
          autoFocus
          onChange={(event) => setUrl(event.target.value)}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Events</legend>
          <div className="grid grid-cols-2 gap-2">
            {WEBHOOK_EVENTS.map((type) => (
              <label
                key={type}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  className="accent-accent size-4"
                  checked={events.includes(type)}
                  onChange={() => toggle(type)}
                />
                {WEBHOOK_EVENT_LABELS[type]}
              </label>
            ))}
          </div>
        </fieldset>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={!events.length}
          loading={create.isPending}
        >
          Add webhook
        </Button>
      </form>
    </Modal>
  );
}
