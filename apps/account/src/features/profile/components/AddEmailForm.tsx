import type { AuthError } from "@soroi/auth/errors";
import { useState } from "react";
import { ReauthError } from "~/features/profile/components/ReauthError";
import { ownAccountMessage } from "~/features/profile/email-messages";
import { addEmail } from "~/features/profile/functions";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { TextField } from "~/ui/TextField";

// Sends the link that adds an e-mail to the account. The invite page gives the address, the Profile page asks for it.
export function AddEmailForm({
  email,
  own,
  next,
  hasPassword,
  onSent,
  onCancel,
}: {
  email?: string;
  own: string[];
  next: string;
  hasPassword: boolean;
  onSent: (email: string) => void;
  onCancel?: () => void;
}) {
  const [error, setError] = useState<AuthError | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const address = (email ?? String(form.get("email")))
          .trim()
          .toLowerCase();
        setError(null);
        if (own.includes(address))
          return setTaken(`${address} is on your account already.`);
        setPending(true);
        const result = await addEmail({
          data: {
            email: address,
            password: hasPassword ? String(form.get("password")) : undefined,
            next,
          },
        });
        setPending(false);
        setTaken(
          !result.ok && result.error === "email_taken"
            ? ownAccountMessage(address)
            : null,
        );
        if (result.ok) return onSent(address);
        if (result.error !== "email_taken") setError(result.error);
      }}
    >
      <div className={`grid gap-3 ${email ? "" : "sm:grid-cols-2"}`}>
        {email ? null : (
          <TextField
            label="E-mail to add"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
          />
        )}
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
      <FormError message={taken} />
      <ReauthError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" loading={pending}>
          Send link
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
