import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { requestPasswordReset } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

const route = getRouteApi("/forgot-password");

export function ForgotPasswordPage() {
  const options = route.useLoaderData();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title="Reset your password"
      description={
        sentTo
          ? `If ${sentTo} has an account, we sent a link to the main e-mail of that account. Open it within 1 hour.`
          : options.email
            ? "We send you a link to choose a new one."
            : "Password reset is not open yet. Ask the owner of your workspace."
      }
    >
      {options.email && !sentTo ? (
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const email = String(
              new FormData(event.currentTarget).get("email"),
            );
            setPending(true);
            const result = await requestPasswordReset({ data: { email } });
            setPending(false);
            if (!result.ok) return setError(messages.en[result.error]);
            setSentTo(email);
          }}
        >
          <TextField
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
          />
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" variant="primary" loading={pending}>
            Send link
          </Button>
        </form>
      ) : null}
      <Link to="/login" className="text-accent text-sm hover:underline">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
