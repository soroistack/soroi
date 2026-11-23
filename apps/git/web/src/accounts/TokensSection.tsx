import { useState } from "react";
import { api } from "../app/api";
import { refresh } from "../app/router";
import type { AccessToken } from "../app/types";
import { Button } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { EmptyState } from "../ui/EmptyState";
import { FormError } from "../ui/FormError";
import { RelativeTime } from "../ui/RelativeTime";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function TokensSection({ tokens }: { tokens: AccessToken[] }) {
  const [created, setCreated] = useState("");
  const create = useAction(async (form: HTMLFormElement) => {
    const res = await api<{ token: string }>("POST", "/api/tokens", { name: new FormData(form).get("name") });
    form.reset();
    setCreated(res.token);
    await refresh();
  });
  const remove = useAction(async (id: number) => {
    await api("DELETE", `/api/tokens/${id}`);
    await refresh();
  });

  return (
    <section>
      <SectionHeader title="Access tokens" description="Use a token as the password for git over HTTPS, or for the API." />

      {created && (
        <div className="mb-4 rounded-lg border border-accent bg-accent-soft p-4">
          <p className="text-sm font-medium">Copy the token now. It is not shown again.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-panel px-2.5 py-1.5 font-mono text-xs">{created}</code>
            <CopyButton text={created} />
          </div>
        </div>
      )}

      <form
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          create.run(e.currentTarget);
        }}
      >
        <TextInput name="name" placeholder="Token name, for example CI" required className="max-w-xs" />
        <Button variant="primary" disabled={create.busy}>
          Create token
        </Button>
      </form>
      <FormError message={create.error || remove.error} />

      {tokens.length === 0 ? (
        <EmptyState title="No tokens yet" />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-4 px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-sm font-medium">{t.name}</p>
              <p className="hidden text-xs text-faint sm:block">
                Created <RelativeTime unix={t.createdAt} />
                {t.lastUsedAt && (
                  <>
                    , used <RelativeTime unix={t.lastUsedAt} />
                  </>
                )}
              </p>
              <Button size="sm" variant="danger" disabled={remove.busy} onClick={() => remove.run(t.id)}>
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
