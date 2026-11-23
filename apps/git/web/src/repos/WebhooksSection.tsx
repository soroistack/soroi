import { api } from "../app/api";
import { refresh } from "../app/router";
import type { RepoContext, Webhook } from "../app/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

const eventLabels: Record<string, string> = { push: "Pushes", merge_request: "Merge requests" };

function deliveryTone(status: number) {
  return status >= 200 && status < 300 ? "text-ion" : "text-danger";
}

export function WebhooksSection({ repo, hooks, events }: { repo: RepoContext; hooks: Webhook[]; events: string[] }) {
  const base = `/api/repos/${repo.namespace}/${repo.name}/webhooks`;
  const add = useAction(async (form: HTMLFormElement) => {
    const f = new FormData(form);
    await api("POST", base, { url: f.get("url"), secret: f.get("secret"), events: f.getAll("events") });
    form.reset();
    await refresh();
  });
  const act = useAction(async (method: string, path: string) => {
    await api(method, path);
    await refresh();
  });

  return (
    <section>
      <SectionHeader
        title="Webhooks"
        description="Send a POST to your CI or chat on each event. With a secret, the X-Hub-Signature-256 header carries an HMAC-SHA256 of the body."
      />
      {hooks.length > 0 && (
        <ul className={`${panel} mb-4 divide-y divide-line`}>
          {hooks.map((h) => (
            <li key={h.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs text-fg">{h.url}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                    {h.events.map((e) => eventLabels[e] ?? e).join(", ")}
                    {h.hasSecret && <Badge tone="ion">Signed</Badge>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => act.run("POST", `${base}/${h.id}/ping`)} disabled={act.busy}>
                    Test
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => act.run("DELETE", `${base}/${h.id}`)} disabled={act.busy}>
                    Delete
                  </Button>
                </div>
              </div>
              {h.deliveries.length > 0 && (
                <ul className="mt-3 space-y-0.5 overflow-x-auto rounded-control border border-line bg-raised/40 px-3 py-2 font-mono text-xs">
                  {h.deliveries.map((d) => (
                    <li key={d.id} className="flex min-w-max gap-3 text-fg-muted sm:min-w-0">
                      <span className={`w-8 ${deliveryTone(d.status)}`}>{d.status || "ERR"}</span>
                      <span className="w-28">{d.event}</span>
                      <span className="w-14 text-right tabular-nums">{d.durationMs} ms</span>
                      <span className="min-w-0 flex-1 truncate text-danger">{d.error}</span>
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
          add.run(e.currentTarget);
        }}
      >
        <Field label="Payload URL">
          <TextInput name="url" type="url" required placeholder="https://ci.example.com/hooks/plaingit" {...noAutofill} />
        </Field>
        <Field label="Secret" hint="Optional. The receiver uses it to check that the request came from here.">
          <TextInput name="secret" autoComplete="off" />
        </Field>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {events.map((e) => (
            <label key={e} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" name="events" value={e} defaultChecked className="size-4 cursor-pointer accent-accent" />
              {eventLabels[e] ?? e}
            </label>
          ))}
        </fieldset>
        <FormError message={add.error || act.error} />
        <Button variant="primary" disabled={add.busy}>
          Add webhook
        </Button>
      </form>
    </section>
  );
}
