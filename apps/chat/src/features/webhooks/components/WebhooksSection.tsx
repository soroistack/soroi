import { useQuery } from "@tanstack/react-query";
import { NewWebhookForm } from "~/features/webhooks/components/NewWebhookForm";
import { WebhookItem } from "~/features/webhooks/components/WebhookItem";
import { useTRPC } from "~/platform/trpc-client";

export function WebhooksSection({ channelId }: { channelId: string }) {
  const trpc = useTRPC();
  const list = useQuery(trpc.webhooks.list.queryOptions({ channelId }));
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Webhooks</h3>
      {list.data?.length ? (
        <ul className="flex flex-col gap-2">
          {list.data.map((hook) => (
            <WebhookItem key={hook.id} hook={hook} />
          ))}
        </ul>
      ) : null}
      <NewWebhookForm channelId={channelId} />
    </section>
  );
}
