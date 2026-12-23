import type { Settings } from "~/features/settings/server/service";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";
import { CodeField } from "~/ui/CodeField";
import { Section } from "~/ui/Section";

const linkClasses =
  "text-accent underline underline-offset-3 transition-opacity hover:opacity-75";

export function SendConnection({ settings }: { settings: Settings }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(!settings.connected);
  const [apiKey, setApiKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const connect = useMutation(
    trpc.settings.connect.mutationOptions({
      onSuccess: () => {
        toast.success("Connected.");
        setApiKey("");
        setWebhookSecret("");
        setIsOpen(false);
      },
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.settings.pathFilter()),
    }),
  );

  if (!isOpen) {
    return (
      <Section
        title="Soroi Send"
        text="Connected. Every campaign goes out through it."
      >
        <Button className="self-start" onClick={() => setIsOpen(true)}>
          Use another key
        </Button>
      </Section>
    );
  }

  return (
    <Section
      title="Soroi Send"
      text="Campaigns sends through Soroi Send. Your from address must be on a domain you confirmed there."
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate({ apiKey, webhookSecret });
        }}
      >
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            In Send, open{" "}
            <a
              href={appUrl("send", SOROI_DOMAIN, "/keys")}
              className={linkClasses}
            >
              API keys
            </a>{" "}
            and make a key that can send, read and cancel e-mails.
          </p>
          <TextField
            label="API key"
            type="password"
            autoComplete="off"
            placeholder="snd_"
            required
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            Then open{" "}
            <a
              href={appUrl("send", SOROI_DOMAIN, "/webhooks")}
              className={linkClasses}
            >
              Webhooks
            </a>{" "}
            and add this URL for the events delivered, bounced, complained,
            suppressed and failed.
          </p>
          <CodeField label="URL" value={settings.eventsUrl} />
          <TextField
            label="Signing secret"
            type="password"
            autoComplete="off"
            placeholder="whsec_"
            required
            value={webhookSecret}
            onChange={(event) => setWebhookSecret(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          loading={connect.isPending}
        >
          Connect
        </Button>
      </form>
    </Section>
  );
}
