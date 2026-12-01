import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { getRouteApi } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { GoogleButton } from "~/features/session/components/GoogleButton";
import { reauthenticate } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

const route = getRouteApi("/reauth");

// Other Soroi apps send people here before a sensitive action, and get them back on `next`.
export function ReauthPage() {
  const { next } = route.useSearch();
  const { options } = route.useRouteContext();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const code = options.method === "code";

  if (options.method === "sign_in") {
    return (
      <AuthLayout
        title="Confirm it is you"
        description="Sign in again to continue. It counts for 15 minutes."
      >
        {options.google ? (
          <GoogleButton next={next} />
        ) : (
          <p className="text-fg-muted text-sm">
            Sign out and sign in again, then try this within 15 minutes.
          </p>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Confirm it is you"
      description={
        code
          ? "Enter the code from your authenticator app, or a recovery code. It counts for 15 minutes."
          : "Enter your password to continue. It counts for 15 minutes."
      }
    >
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("proof"));
          setPending(true);
          const result = await reauthenticate({
            data: code
              ? { code: value.replace(/\s/g, "") }
              : { password: value },
          });
          if (result.ok) return window.location.assign(next ?? "/");
          setPending(false);
          setError(
            result.error === "invalid_credentials"
              ? "Wrong password."
              : messages.en[result.error],
          );
        }}
      >
        <TextField
          label={code ? "Code" : "Password"}
          name="proof"
          type={code ? "text" : "password"}
          autoComplete={code ? "one-time-code" : "current-password"}
          required
          autoFocus
        />
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <Button type="submit" variant="primary" loading={pending}>
          Continue
        </Button>
      </form>
    </AuthLayout>
  );
}
