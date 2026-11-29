import { useState } from "react";
import { deleteAccount } from "~/features/profile/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Modal } from "~/ui/Modal";
import { TextField } from "~/ui/TextField";

export function DeleteAccountModal({
  email,
  hasPassword,
  onClose,
}: {
  email: string;
  hasPassword: boolean;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Modal title="Delete your account" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (!hasPassword && String(form.get("confirm")).trim() !== email) {
            return setError(`Type ${email} to confirm.`);
          }
          setPending(true);
          const result = await deleteAccount({
            data: {
              password: hasPassword ? String(form.get("password")) : undefined,
            },
          });
          setPending(false);
          if (!result.ok)
            return setError(authMessage(result.error, hasPassword));
          window.location.assign("/login");
        }}
      >
        <ul className="text-fg-muted flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>You can no longer sign in to any Soroi app as {email}.</li>
          <li>
            Workspaces where you are the only person are deleted, with their
            data in every app.
          </li>
          <li>You leave every other workspace. This cannot be undone.</li>
        </ul>
        {hasPassword ? (
          <TextField
            label="Your password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
          />
        ) : (
          <TextField
            label={`Type ${email} to confirm`}
            name="confirm"
            autoComplete="off"
            spellCheck={false}
            required
            autoFocus
          />
        )}
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Keep my account
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Delete account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
