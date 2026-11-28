import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { requestReset } from "~/functions";

export const Route = createFileRoute("/forgot")({ component: Forgot });

function Forgot() {
  const [sent, setSent] = useState(false);
  const run = useServerFn(requestReset);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await run({ data: { email: String(form.get("email")) } });
    if (result.ok) setSent(true);
  }

  if (sent) return <p data-testid="reset-sent">If the e-mail has an account, we sent a link.</p>;
  return (
    <main>
      <h1>Forgot password</h1>
      <form onSubmit={submit}>
        <input name="email" type="email" placeholder="E-mail" required />
        <button>Send link</button>
      </form>
    </main>
  );
}
