import { useState } from "react";
import { authClient } from "~/features/accounts/auth-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function SignUpForm({ redirect }: { redirect: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(form: FormData) {
    setPending(true);
    setError(null);
    const result = await authClient.signUp.email({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (result.error) {
      setPending(false);
      setError(result.error.message ?? "Sign-up failed.");
      return;
    }
    window.location.assign(redirect);
  }

  return (
    <form action={submit} className="flex flex-col gap-4">
      <Field
        label="Name"
        htmlFor="name"
        hint="Shown next to every change you make."
      >
        <Input id="name" name="name" autoComplete="name" required />
      </Field>
      <Field label="E-mail" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        hint="At least 10 characters."
        error={error}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Create account
      </Button>
    </form>
  );
}
