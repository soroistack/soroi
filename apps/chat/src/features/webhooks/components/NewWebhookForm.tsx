import type { WebhookKind } from "~/features/webhooks/server/schema";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const KINDS: { kind: WebhookKind; label: string; hint: string }[] = [
  {
    kind: "incoming",
    label: "Incoming",
    hint: "Other tools post to the channel through a secret URL.",
  },
  {
    kind: "outgoing",
    label: "Outgoing",
    hint: "Chat sends every new message in the channel to your URL.",
  },
];

export function NewWebhookForm({ channelId }: { channelId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<WebhookKind>("incoming");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const create = useMutation(
    trpc.webhooks.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.webhooks.list.pathFilter());
        setName("");
        setUrl("");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const ready = name.trim() && (kind === "incoming" || url.trim());

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) create.mutate({ channelId, kind, name, url });
      }}
    >
      <div className="bg-canvas/60 rounded-control grid grid-cols-2 gap-1 p-1">
        {KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            aria-pressed={kind === item.kind}
            onClick={() => setKind(item.kind)}
            className={cn(
              "rounded-control text-caption cursor-pointer px-3 py-1.5 font-medium transition-colors",
              kind === item.kind
                ? "bg-raised text-fg"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="text-fg-muted text-caption">
        {KINDS.find((item) => item.kind === kind)!.hint}
      </p>
      <input
        className={`${inputClasses} h-10`}
        placeholder={
          kind === "incoming"
            ? "Bot name, like Deploys"
            : "Name, like Event log"
        }
        aria-label="Webhook name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={80}
      />
      {kind === "outgoing" ? (
        <input
          className={`${inputClasses} h-10`}
          placeholder="https://example.com/hook"
          aria-label="Receiver URL"
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          maxLength={2000}
        />
      ) : null}
      <div className="flex justify-end">
        <Button
          type="submit"
          size="sm"
          variant="primary"
          disabled={!ready}
          loading={create.isPending}
        >
          Make webhook
        </Button>
      </div>
    </form>
  );
}
