import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { unlinkProvider } from "~/features/security/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { formatDate } from "~/ui/format-date";
import { FormError } from "~/ui/FormError";
import { GoogleMark } from "~/ui/GoogleMark";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

export function GoogleRow({
  account,
  hasPassword,
}: {
  account: { email: string | null; createdAt: Date } | null;
  hasPassword: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function unlink(password?: string) {
    setPending(true);
    const result = await unlinkProvider({
      data: { provider: "google", password },
    });
    setPending(false);
    if (!result.ok) return setError(authMessage(result.error, hasPassword));
    setError(null);
    setConfirming(false);
    toast.success("Google is disconnected");
    await router.invalidate();
  }

  return (
    <SettingRow
      label={
        <span className="flex items-center gap-2">
          <GoogleMark className="size-4" />
          Google
        </span>
      }
      value={
        account
          ? `Connected to ${account.email ?? "your Google account"} since ${formatDate(account.createdAt)}.`
          : "Sign in with your Google account instead of a password."
      }
      action={
        account ? (
          confirming ? null : (
            <Button
              size="sm"
              loading={pending}
              onClick={() =>
                hasPassword ? setConfirming(true) : void unlink()
              }
            >
              Disconnect
            </Button>
          )
        ) : (
          <a
            href="/auth/google?link=1&next=/security"
            className={buttonVariants({ size: "sm" })}
          >
            Connect Google
          </a>
        )
      }
    >
      {confirming ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void unlink(String(form.get("password")));
          }}
        >
          <TextField
            label="Your password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            className="max-w-sm"
          />
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="danger" size="sm" loading={pending}>
              Disconnect Google
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <FormError message={error} />
      )}
    </SettingRow>
  );
}
