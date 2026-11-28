import type { AuthError } from "@kaaarel/auth/errors";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import { verifyTwoFactor } from "~/functions";

export const Route = createFileRoute("/login_/two-factor")({ component: TwoFactor });

function TwoFactor() {
  const [error, setError] = useState<AuthError>();
  const run = useServerFn(verifyTwoFactor);
  const navigate = useNavigate();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await run({ data: { code: String(form.get("code")) } });
    if (!result.ok) return setError(result.error);
    navigate({ href: result.redirectTo });
  }

  return (
    <main>
      <h1>Two-factor code</h1>
      <form onSubmit={submit}>
        <input name="code" autoComplete="one-time-code" placeholder="123456 or recovery code" required />
        {error && <p role="alert" data-error={error}>{describe(error)}</p>}
        <button>Verify</button>
      </form>
    </main>
  );
}
