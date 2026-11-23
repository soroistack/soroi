import { api } from "../app/api";
import { refresh } from "../app/router";
import type { SSHKey } from "../app/types";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Icon } from "../ui/Icon";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { SectionHeader } from "../ui/SectionHeader";
import { TextArea } from "../ui/TextArea";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function SSHKeysSection({ keys }: { keys: SSHKey[] }) {
  const add = useAction(async (form: HTMLFormElement) => {
    const data = new FormData(form);
    await api("POST", "/api/keys", { name: data.get("name"), publicKey: data.get("publicKey") });
    form.reset();
    await refresh();
  });
  const remove = useAction(async (id: number) => {
    await api("DELETE", `/api/keys/${id}`);
    await refresh();
  });

  return (
    <section>
      <SectionHeader title="SSH keys" description="Keys that can push and pull over SSH as you." />
      {keys.length === 0 ? (
        <EmptyState title="No SSH keys yet" icon="key">
          Add your public key below. It usually lives in <span className="font-mono text-xs">~/.ssh/id_ed25519.pub</span>.
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-y divide-line`}>
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
              <span className="grid size-8 shrink-0 place-items-center rounded-control border border-line bg-raised/60 text-fg-muted">
                <Icon name="key" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{k.name}</p>
                <p className="truncate font-mono text-xs text-fg-muted">
                  {k.keyType} {k.fingerprint}
                </p>
              </div>
              <p className="hidden text-xs text-fg-subtle sm:block">
                {k.lastUsedAt ? (
                  <>
                    Used <RelativeTime unix={k.lastUsedAt} />
                  </>
                ) : (
                  "Never used"
                )}
              </p>
              <Button size="sm" variant="danger" disabled={remove.busy} onClick={() => remove.run(k.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form
        className={`${panel} mt-6 space-y-4 p-4 sm:p-5`}
        onSubmit={(e) => {
          e.preventDefault();
          add.run(e.currentTarget);
        }}
      >
        <h3 className="text-sm font-semibold">Add a key</h3>
        <Field label="Name" hint="Leave empty to use the key comment.">
          <TextInput name="name" placeholder="Laptop" {...noAutofill} />
        </Field>
        <Field label="Public key">
          <TextArea name="publicKey" required rows={3} placeholder="ssh-ed25519 AAAA... you@laptop" className="font-mono text-xs" {...noAutofill} />
        </Field>
        <FormError message={add.error || remove.error} />
        <Button variant="primary" disabled={add.busy}>
          Add key
        </Button>
      </form>
    </section>
  );
}
