import { useState } from "react";
import { changeEmail } from "~/features/profile/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

export function EmailRow({
  email,
  hasPassword,
  canChange,
}: {
  email: string;
  hasPassword: boolean;
  canChange: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <SettingRow
      label="E-mail"
      value={email}
      action={
        editing || !canChange ? null : (
          <Button
            size="sm"
            onClick={() => {
              setSentTo(null);
              setEditing(true);
            }}
          >
            Change
          </Button>
        )
      }
    >
      {sentTo ? (
        <p className="rounded-control bg-raised/60 text-fg-muted px-3 py-2.5 text-sm">
          We sent a link to <span className="text-fg">{sentTo}</span>. Open it
          in this browser within 24 hours. Your e-mail changes after that.
        </p>
      ) : null}
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const next = String(form.get("email")).trim();
            setPending(true);
            const result = await changeEmail({
              data: {
                email: next,
                password: hasPassword
                  ? String(form.get("password"))
                  : undefined,
              },
            });
            setPending(false);
            if (!result.ok)
              return setError(authMessage(result.error, hasPassword));
            setError(null);
            setEditing(false);
            setSentTo(next);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="New e-mail"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
            />
            {hasPassword ? (
              <TextField
                label="Your password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            ) : null}
          </div>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={pending}>
              Send link
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
