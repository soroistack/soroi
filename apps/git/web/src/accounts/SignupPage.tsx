import { api } from "../app/api";
import type { PageOf } from "../app/types";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Link } from "../ui/Link";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";
import { AuthCard } from "./AuthCard";

export function SignupPage({ page }: { page: PageOf<"signup"> }) {
  const signup = useAction(async (form: FormData) => {
    await api("POST", "/api/signup", Object.fromEntries(form));
    location.href = "/settings/keys";
  });

  if (!page.data.allowed) {
    return (
      <AuthCard title="Sign up is closed">
        <p className="text-sm text-muted">Ask the admin of this instance to start it with open signup.</p>
        <Link href="/login" className="mt-4 inline-block text-sm text-accent hover:underline">
          Log in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={page.data.firstUser ? "Create the admin account" : "Create an account"}
      subtitle={page.data.firstUser ? "This is a new instance. The first account becomes the admin." : undefined}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          signup.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Username" hint="Your repos live at /username/repo.">
          <TextInput name="username" autoComplete="username" autoFocus required pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,38}" />
        </Field>
        <Field label="Email">
          <TextInput name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <TextInput name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <FormError message={signup.error} />
        <Button variant="primary" className="w-full" disabled={signup.busy}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
