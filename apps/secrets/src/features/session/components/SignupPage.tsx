import { useState } from "react";
import { messages } from "@kaaarel/auth/errors";
import { Link, useSearch } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { signUp } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

export function SignupPage() {
  const { next } = useSearch({ from: "/signup" });
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your e-mail"
        description={`We sent a link to ${sentTo}. Open it to finish signing up.`}
      >
        <Link
          to="/login"
          search={{ next }}
          className="text-accent text-sm hover:underline"
        >
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Sign up"
      description="You need a verified e-mail before a teammate can invite you."
    >
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const email = String(form.get("email"));
          setPending(true);
          const result = await signUp({
            data: {
              email,
              password: String(form.get("password")),
              name: String(form.get("name")),
              next,
            },
          });
          setPending(false);
          if (!result.ok) return setError(messages.en[result.error]);
          setSentTo(email);
        }}
      >
        <TextField
          label="Name"
          name="name"
          autoComplete="name"
          required
          autoFocus
        />
        <TextField
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <Button type="submit" variant="primary" loading={pending}>
          Create account
        </Button>
      </form>
      <p className="text-fg-muted text-sm">
        Have an account?{" "}
        <Link
          to="/login"
          search={{ next }}
          className="text-accent hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
