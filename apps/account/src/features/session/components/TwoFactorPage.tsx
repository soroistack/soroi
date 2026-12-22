import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Link } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { verifyTwoFactor } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

export function TwoFactorPage() {
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title="Enter your code"
      description={
        recovery
          ? "Enter one of the recovery codes you saved. Each code works once."
          : "Open your authenticator app and enter the 6-digit code for Soroi."
      }
    >
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setPending(true);
          const result = await verifyTwoFactor({
            data: { code: String(form.get("code")).replace(/\s/g, "") },
          });
          setPending(false);
          if (!result.ok) {
            setExpired(result.error === "challenge_expired");
            return setError(messages.en[result.error]);
          }
          // redirectTo is safe: a path here or a page of another Soroi app. A full page load,
          // because server routes such as /unlock and /oauth/authorize have no page in the router.
          window.location.assign(result.redirectTo);
        }}
      >
        {recovery ? (
          <TextField
            key="recovery"
            label="Recovery code"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXXX-XXXXX"
            required
            autoFocus
          />
        ) : (
          <TextField
            key="totp"
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            placeholder="123456"
            required
            autoFocus
          />
        )}
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        {expired ? (
          <Link to="/login" className="text-accent text-sm hover:underline">
            Back to sign in
          </Link>
        ) : (
          <Button type="submit" variant="primary" loading={pending}>
            Continue
          </Button>
        )}
      </form>
      <button
        type="button"
        onClick={() => {
          setRecovery(!recovery);
          setError(null);
        }}
        className="text-accent cursor-pointer self-start text-sm hover:underline"
      >
        {recovery ? "Use your authenticator app" : "Use a recovery code"}
      </button>
    </AuthLayout>
  );
}
