import type { RepoHeader } from "~/features/browse/browse";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  WEBHOOK_EVENTS,
  webhookEventLabels,
} from "~/features/webhooks/webhooks";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextInput } from "~/ui/TextInput";

function deliveryTone(status: number) {
  return status >= 200 && status < 300 ? "text-ion" : "text-danger";
}

const labelOf = (event: string) =>
  event in webhookEventLabels
    ? webhookEventLabels[event as keyof typeof webhookEventLabels]
    : event;

export function WebhooksSection({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const target = { ns: repo.namespace, name: repo.name };
  const { data: hooks } = useSuspenseQuery(
    trpc.webhooks.list.queryOptions(target),
  );
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.webhooks.list.queryKey(target),
    });
  const add = useMutation(
    trpc.webhooks.create.mutationOptions({ onSuccess: refresh }),
  );
  const ping = useMutation(
    trpc.webhooks.ping.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.webhooks.remove.mutationOptions({ onSuccess: refresh }),
  );
  const busy = ping.isPending || remove.isPending;

  return (
    <section>
      <SectionHeader
        title="Webhooks"
        description="Send a POST to your CI or chat on each event. With a secret, the X-Hub-Signature-256 header carries an HMAC-SHA256 of the body."
      />
      {hooks.length > 0 && (
        <ul className={`${panel} divide-line mb-4 divide-y`}>
          {hooks.map((h) => (
            <li key={h.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-fg truncate font-mono text-xs">{h.url}</p>
                  <p className="text-fg-muted mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    {h.events.map(labelOf).join(", ")}
                    {h.hasSecret && <Badge tone="ion">Signed</Badge>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => ping.mutate({ ...target, id: h.id })}
                    disabled={busy}
                  >
                    Test
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => remove.mutate({ ...target, id: h.id })}
                    disabled={busy}
                  >
                    Delete
                  </Button>
                </div>
              </div>
              {h.deliveries.length > 0 && (
                <ul className="rounded-control border-line bg-raised/40 mt-3 space-y-0.5 overflow-x-auto border px-3 py-2 font-mono text-xs">
                  {h.deliveries.map((d) => (
                    <li
                      key={d.id}
                      className="text-fg-muted flex min-w-max gap-3 sm:min-w-0"
                    >
                      <span className={`w-8 ${deliveryTone(d.status)}`}>
                        {d.status || "ERR"}
                      </span>
                      <span className="w-28">{d.event}</span>
                      <span className="w-14 text-right tabular-nums">
                        {d.durationMs} ms
                      </span>
                      <span className="text-danger min-w-0 flex-1 truncate">
                        {d.error}
                      </span>
                      <span className="text-fg-subtle">
                        <RelativeTime unix={d.createdAt} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className={`${panel} space-y-4 p-4 sm:p-5`}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          add.mutate(
            {
              ...target,
              url: formText(f, "url"),
              secret: formText(f, "secret"),
              events: f.getAll("events").filter((v) => typeof v === "string"),
            },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <Field label="Payload URL">
          <TextInput
            name="url"
            type="url"
            required
            placeholder="https://ci.example.com/hooks/plaingit"
            {...noAutofill}
          />
        </Field>
        <Field
          label="Secret"
          hint="Optional. The receiver uses it to check that the request came from here."
        >
          <TextInput name="secret" autoComplete="off" />
        </Field>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {WEBHOOK_EVENTS.map((e) => (
            <label key={e} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                name="events"
                value={e}
                defaultChecked
                className="accent-accent size-4 cursor-pointer"
              />
              {webhookEventLabels[e]}
            </label>
          ))}
        </fieldset>
        <FormError
          message={
            add.error?.message ??
            ping.error?.message ??
            remove.error?.message ??
            ""
          }
        />
        <Button variant="primary" disabled={add.isPending}>
          Add webhook
        </Button>
      </form>
    </section>
  );
}
