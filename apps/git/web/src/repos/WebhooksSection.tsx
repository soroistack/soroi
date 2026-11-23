import { api } from "../app/api";
import { refresh } from "../app/router";
import type { RepoContext, Webhook } from "../app/types";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { RelativeTime } from "../ui/RelativeTime";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

const eventLabels: Record<string, string> = { push: "Pushes", merge_request: "Merge requests" };

function deliveryTone(status: number) {
  return status >= 200 && status < 300 ? "text-add" : "text-del";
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
        <ul className="mb-4 divide-y divide-line rounded-lg border border-line bg-panel">
          {hooks.map((h) => (
            <li key={h.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs">{h.url}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {h.events.map((e) => eventLabels[e] ?? e).join(", ")}
                    {h.hasSecret && " · signed"}
                  </p>
                </div>
                <Button size="sm" onClick={() => act.run("POST", `${base}/${h.id}/ping`)} disabled={act.busy}>
                  Test
                </Button>
                <Button size="sm" variant="danger" onClick={() => act.run("DELETE", `${base}/${h.id}`)} disabled={act.busy}>
                  Delete
                </Button>
              </div>
              {h.deliveries.length > 0 && (
                <ul className="mt-2 space-y-0.5 font-mono text-xs">
                  {h.deliveries.map((d) => (
                    <li key={d.id} className="flex gap-3 text-muted">
                      <span className={`w-8 ${deliveryTone(d.status)}`}>{d.status || "ERR"}</span>
                      <span className="w-28">{d.event}</span>
                      <span className="w-14 text-right">{d.durationMs} ms</span>
                      <span className="min-w-0 flex-1 truncate text-del">{d.error}</span>
                      <span className="text-faint">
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
        className="space-y-3 rounded-lg border border-line bg-panel p-4"
        onSubmit={(e) => {
          e.preventDefault();
          add.run(e.currentTarget);
        }}
      >
        <Field label="Payload URL">
          <TextInput name="url" type="url" required placeholder="https://ci.example.com/hooks/plaingit" />
        </Field>
        <Field label="Secret" hint="Optional. The receiver uses it to check that the request came from here.">
          <TextInput name="secret" autoComplete="off" />
        </Field>
        <fieldset className="flex gap-4 text-sm">
          {events.map((e) => (
            <label key={e} className="flex items-center gap-2">
              <input type="checkbox" name="events" value={e} defaultChecked className="accent-accent" />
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
