import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { changePassword } from "~/features/security/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

export function PasswordRow({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <SettingRow
      label={
        <span className="flex items-center gap-2">
          <KeyRound className="text-fg-subtle size-4" />
          Password
        </span>
      }
      value={
        hasPassword
          ? "You sign in with your e-mail and password."
          : "No password yet. You sign in with Google."
      }
      action={
        editing ? null : (
          <Button size="sm" onClick={() => setEditing(true)}>
            {hasPassword ? "Change password" : "Set a password"}
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setPending(true);
            const result = await changePassword({
              data: {
                current: hasPassword ? String(form.get("current")) : undefined,
                next: String(form.get("next")),
              },
            });
            setPending(false);
            if (!result.ok) {
              return setError(
                result.error === "invalid_credentials"
                  ? "The current password is wrong."
                  : authMessage(result.error, hasPassword),
              );
            }
            setError(null);
            setEditing(false);
            toast.success("Password changed", {
              description: "Your other devices are signed out.",
            });
            await router.invalidate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {hasPassword ? (
              <TextField
                label="Current password"
                name="current"
                type="password"
                autoComplete="current-password"
                required
                autoFocus
              />
            ) : null}
            <TextField
              label="New password"
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              autoFocus={!hasPassword}
            />
          </div>
          <p className="text-fg-subtle text-caption">
            At least 10 characters. Your other devices are signed out.
          </p>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={pending}>
              Save password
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
