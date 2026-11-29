import type { AuthError } from "@soroi/auth/errors";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

type Result = { ok: true } | { ok: false; error: AuthError };

export function PasswordConfirm({
  onConfirm,
  onCancel,
}: {
  onConfirm: (password: string) => Promise<Result>;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex max-w-sm flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setPending(true);
        const result = await onConfirm(String(form.get("password")));
        setPending(false);
        if (result.ok) return;
        setError(
          result.error === "invalid_credentials"
            ? "Wrong password."
            : messages.en[result.error],
        );
      }}
    >
      <p className="text-fg-muted text-sm">Enter your password to continue.</p>
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
      />
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={pending}>
          Continue
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
