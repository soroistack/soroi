import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { GoogleButton } from "~/features/session/components/GoogleButton";
import { OrDivider } from "~/features/session/components/OrDivider";
import { signUp } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

const route = getRouteApi("/signup");

export function SignupPage() {
  const { next, email: invited } = route.useSearch();
  const options = route.useLoaderData();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!options.email) {
    return (
      <AuthLayout
        title="Sign-up is not open yet"
        description="Ask the owner of your workspace to make you an account."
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
      {options.google ? (
        <div className="flex flex-col gap-6">
          <GoogleButton next={next} />
          <OrDivider />
        </div>
      ) : null}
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
          defaultValue={invited}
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
