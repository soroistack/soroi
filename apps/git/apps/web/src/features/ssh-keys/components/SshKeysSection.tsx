import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ConfirmSignIn } from "~/features/accounts/components/ConfirmSignIn";
import { useRecentSignIn } from "~/features/accounts/use-recent-sign-in";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { EmptyState } from "~/ui/EmptyState";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextArea } from "~/ui/TextArea";
import { TextInput } from "~/ui/TextInput";

export function SshKeysSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const recentSignIn = useRecentSignIn();
  const { data: keys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.sshKeys.list.queryKey() });
  const add = useMutation(
    trpc.sshKeys.add.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.sshKeys.remove.mutationOptions({ onSuccess: refresh }),
  );

  return (
    <section>
      <SectionHeader
        title="SSH keys"
        description="Keys that can push and pull over SSH as you."
      />
      {keys.length === 0 ? (
        <EmptyState title="No SSH keys yet" icon="key">
          Add your public key below. It usually lives in{" "}
          <span className="font-mono text-xs">~/.ssh/id_ed25519.pub</span>.
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-line divide-y`}>
          {keys.map((k) => (
            <li
              key={k.id}
              className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5"
            >
              <span className="rounded-control border-line bg-raised/60 text-fg-muted grid size-8 shrink-0 place-items-center border">
                <Icon name="key" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-fg text-sm font-medium">{k.name}</p>
                <p className="text-fg-muted truncate font-mono text-xs">
                  {k.keyType} {k.fingerprint}
                </p>
              </div>
              <p className="text-fg-subtle hidden text-xs sm:block">
                {k.lastUsedAt ? (
                  <>
                    Used <RelativeTime unix={k.lastUsedAt.getTime() / 1000} />
                  </>
                ) : (
                  "Never used"
                )}
              </p>
              <Button
                size="sm"
                variant="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: k.id })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {recentSignIn ? (
        <form
          className={`${panel} mt-6 space-y-4 p-4 sm:p-5`}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            add.mutate(
              {
                name: formText(data, "name"),
                publicKey: formText(data, "publicKey"),
              },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <h3 className="text-sm font-semibold">Add a key</h3>
          <Field label="Name" hint="Leave empty to use the key comment.">
            <TextInput name="name" placeholder="Laptop" {...noAutofill} />
          </Field>
          <Field label="Public key">
            <TextArea
              name="publicKey"
              required
              rows={3}
              placeholder="ssh-ed25519 AAAA... you@laptop"
              className="font-mono text-xs"
              {...noAutofill}
            />
          </Field>
          <FormError
            message={add.error?.message ?? remove.error?.message ?? ""}
          />
          <Button variant="primary" disabled={add.isPending}>
            Add key
          </Button>
        </form>
      ) : (
        <ConfirmSignIn />
      )}
    </section>
  );
}
