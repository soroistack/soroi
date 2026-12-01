import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { resetPassword } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

const route = getRouteApi("/reset-password");

export function ResetPasswordPage() {
  const { token } = route.useSearch();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title={done ? "Password changed" : "Choose a new password"}
      description={
        done
          ? "Sign in with it. You were signed out everywhere else."
          : undefined
      }
    >
      {done ? null : (
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const password = String(
              new FormData(event.currentTarget).get("password"),
            );
            setPending(true);
            const result = await resetPassword({ data: { token, password } });
            setPending(false);
            if (!result.ok) return setError(messages.en[result.error]);
            setDone(true);
          }}
        >
          <TextField
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            required
            autoFocus
          />
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" variant="primary" loading={pending}>
            Save password
          </Button>
        </form>
      )}
      <Link to="/login" className="text-accent text-sm hover:underline">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
