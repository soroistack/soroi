import type { AuthError } from "@kaaarel/auth/errors";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import { signIn } from "~/functions";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { error?: AuthError; next?: string } => ({
    error: search.error as AuthError | undefined,
    next: search.next as string | undefined,
  }),
  component: Login,
});

function Login() {
  const search = Route.useSearch();
  const [error, setError] = useState(search.error);
  const run = useServerFn(signIn);
  const navigate = useNavigate();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await run({
      data: { email: String(form.get("email")), password: String(form.get("password")), next: search.next },
    });
    if (!result.ok) return setError(result.error);
    navigate({ href: result.redirectTo });
  }

  return (
    <main>
      <h1>Sign in</h1>
      <p>
        <a href={`/auth/google?next=${encodeURIComponent(search.next ?? "/app")}`}>Continue with Google</a>
      </p>
      <form onSubmit={submit}>
        <input name="email" type="email" autoComplete="email" placeholder="E-mail" required />
        <input name="password" type="password" autoComplete="current-password" placeholder="Password" required />
        {error && (
          <p role="alert" data-error={error}>
            {describe(error)}
          </p>
        )}
        <button>Sign in</button>
      </form>
      <p>
        <Link to="/forgot">Forgot password?</Link> · <Link to="/signup">Sign up</Link>
      </p>
    </main>
  );
}
