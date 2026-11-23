import { api } from "../app/api";
import { refresh } from "../app/router";
import type { SSHKey } from "../app/types";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { RelativeTime } from "../ui/RelativeTime";
import { SectionHeader } from "../ui/SectionHeader";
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
        <EmptyState title="No SSH keys yet">Add your public key below. It usually lives in ~/.ssh/id_ed25519.pub.</EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{k.name}</p>
                <p className="truncate font-mono text-xs text-muted">
                  {k.keyType} {k.fingerprint}
                </p>
              </div>
              <p className="hidden text-xs text-faint sm:block">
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
        className="mt-6 space-y-4 rounded-lg border border-line bg-panel p-4"
        onSubmit={(e) => {
          e.preventDefault();
          add.run(e.currentTarget);
        }}
      >
        <Field label="Name" hint="Leave empty to use the key comment.">
          <TextInput name="name" placeholder="Laptop" />
        </Field>
        <Field label="Public key">
          <textarea
            name="publicKey"
            required
            rows={3}
            placeholder="ssh-ed25519 AAAA... you@laptop"
            className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-2 font-mono text-xs text-fg placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </Field>
        <FormError message={add.error || remove.error} />
        <Button variant="primary" disabled={add.busy}>
          Add key
        </Button>
      </form>
    </section>
  );
}
