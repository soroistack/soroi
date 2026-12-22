import { useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { NewWebhookDialog } from "~/features/webhooks/components/NewWebhookDialog";
import { WebhookItem } from "~/features/webhooks/components/WebhookItem";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function WebhooksPage() {
  const trpc = useTRPC();
  const isAdmin = useIsAdmin();
  const { data: hooks } = useSuspenseQuery({
    ...trpc.webhooks.list.queryOptions(),
    refetchInterval: 5_000,
  });
  const [adding, setAdding] = useState(false);

  return (
    <Page
      title="Webhooks"
      description="Tell your app what happened to its e-mails, in the same format as Resend."
      actions={
        isAdmin ? (
          <Button variant="primary" onClick={() => setAdding(true)}>
            New webhook
          </Button>
        ) : null
      }
    >
      {hooks.length ? (
        <ul className="flex flex-col gap-3">
          {hooks.map((hook) => (
            <WebhookItem key={hook.id} hook={hook} />
          ))}
        </ul>
      ) : (
        <EmptyNote>No webhooks yet.</EmptyNote>
      )}
      {adding ? <NewWebhookDialog onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}
