import type { AuthError } from "@kaaarel/auth/errors";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import { signUp } from "~/functions";

export const Route = createFileRoute("/signup")({ component: SignUp });

function SignUp() {
  const [error, setError] = useState<AuthError>();
  const [done, setDone] = useState(false);
  const run = useServerFn(signUp);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await run({
      data: { email: String(form.get("email")), password: String(form.get("password")), name: String(form.get("name")) },
    });
    if (!result.ok) return setError(result.error);
    setDone(true);
  }

  if (done) return <p data-testid="check-inbox">Check your inbox for a link to confirm your e-mail.</p>;
  return (
    <main>
      <h1>Sign up</h1>
      <form onSubmit={submit}>
        <input name="name" placeholder="Name" />
        <input name="email" type="email" placeholder="E-mail" required />
        <input name="password" type="password" autoComplete="new-password" placeholder="Password" required />
        {error && <p role="alert" data-error={error}>{describe(error)}</p>}
        <button>Sign up</button>
      </form>
    </main>
  );
}
