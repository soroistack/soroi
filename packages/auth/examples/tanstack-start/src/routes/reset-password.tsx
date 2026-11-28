import type { AuthError } from "@kaaarel/auth/errors";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import { resetPassword } from "~/functions";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({ token: typeof search.token === "string" ? search.token : undefined }),
  component: Reset,
});

function Reset() {
  const token = Route.useSearch().token ?? "";
  const [error, setError] = useState<AuthError>();
  const [done, setDone] = useState(false);
  const run = useServerFn(resetPassword);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await run({ data: { token, password: String(form.get("password")) } });
    if (!result.ok) return setError(result.error);
    setDone(true);
  }

  if (done)
    return (
      <p data-testid="reset-done">
        Password changed. <Link to="/login">Sign in</Link>
      </p>
    );
  return (
    <main>
      <h1>New password</h1>
      <form onSubmit={submit}>
        <input name="password" type="password" autoComplete="new-password" placeholder="New password" required />
        {error && <p role="alert" data-error={error}>{describe(error)}</p>}
        <button>Save</button>
      </form>
    </main>
  );
}
