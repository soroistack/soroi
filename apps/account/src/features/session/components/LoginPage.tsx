import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { signIn } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

export function LoginPage() {
  const { next } = useSearch({ from: "/login" });
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title="Sign in to Soroi"
      description="One account for every Soroi app."
    >
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setPending(true);
          const result = await signIn({
            data: {
              email: String(form.get("email")),
              password: String(form.get("password")),
              next,
            },
          });
          setPending(false);
          if (!result.ok) return setError(messages.en[result.error]);
          // redirectTo is safe: a path here or a page of another Soroi app.
          if (/^https?:/.test(result.redirectTo)) {
            window.location.assign(result.redirectTo);
            return;
          }
          await navigate({ href: result.redirectTo });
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
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <Button type="submit" variant="primary" loading={pending}>
          Sign in
        </Button>
      </form>
      <p className="text-fg-muted text-sm">
        No account yet?{" "}
        <Link
          to="/signup"
          search={{ next }}
          className="text-accent hover:underline"
        >
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
}
