import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { getRouteApi, Link } from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { GoogleButton } from "~/features/session/components/GoogleButton";
import { OrDivider } from "~/features/session/components/OrDivider";
import { signIn } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

const route = getRouteApi("/login");

export function LoginPage() {
  const { next, error: linkError, verified } = route.useSearch();
  const options = route.useLoaderData();
  const [error, setError] = useState<string | null>(
    linkError === "email_taken"
      ? "This Google address is an extra e-mail of a Soroi account. Sign in with that account's password or its main e-mail, then connect Google on the Security page."
      : linkError
        ? messages.en[linkError]
        : null,
  );
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title="Sign in to Soroi"
      description="You sign in once for every Soroi app."
    >
      {verified ? (
        <p className="rounded-control bg-add-bg text-add px-3 py-2.5 text-sm">
          {verified === "reset" ? (
            <>
              E-mail confirmed. Choose a password with{" "}
              <Link to="/forgot-password" className="underline">
                a new link
              </Link>
              , because you opened this one in another browser.
            </>
          ) : (
            "E-mail confirmed. Sign in to continue."
          )}
        </p>
      ) : null}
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
          // redirectTo is safe: a path here or a page of another Soroi app. A full page load,
          // because server routes such as /unlock and /oauth/authorize have no page in the router.
          window.location.assign(result.redirectTo);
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
      {options.email ? (
        <div className="flex flex-col gap-2">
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
          <Link
            to="/forgot-password"
            className="text-accent self-start text-sm hover:underline"
          >
            Forgot your password?
          </Link>
        </div>
      ) : (
        <p className="text-fg-muted text-sm">
          Sign-up and password reset are not open yet.
        </p>
      )}
    </AuthLayout>
  );
}
