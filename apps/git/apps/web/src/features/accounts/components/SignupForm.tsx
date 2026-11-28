import { useRouter } from "@tanstack/react-router";
import { PASSWORD_MIN_LENGTH } from "~/features/accounts/accounts";
import { signUp } from "~/features/accounts/auth-actions";
import { AuthCard } from "~/features/accounts/components/AuthCard";
import { ProviderButtons } from "~/features/accounts/components/ProviderButtons";
import { Button } from "~/ui/Button";
import { buttonClasses } from "~/ui/button-classes";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Link } from "~/ui/Link";
import { TextInput } from "~/ui/TextInput";
import { useAction } from "~/ui/use-action";

export function SignupForm({
  allowed,
  firstUser,
  providers,
}: {
  allowed: boolean;
  firstUser: boolean;
  providers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const signup = useAction(async (form: FormData) => {
    const res = await signUp({
      data: {
        username: formText(form, "username"),
        email: formText(form, "email"),
        password: formText(form, "password"),
      },
    });
    if (!res.ok) throw new Error(res.message);
    await router.invalidate();
    await router.navigate({ href: res.next });
  });

  if (!allowed) {
    return (
      <AuthCard title="Sign up is closed">
        <p className="text-fg-muted text-sm">
          Ask the admin of this instance to start it with open signup.
        </p>
        <Link
          href="/login"
          className={`${buttonClasses("secondary", "md")} mt-5 w-full`}
        >
          Log in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={firstUser ? "Create the admin account" : "Create an account"}
      subtitle={
        firstUser
          ? "This is a new instance. The first account becomes the admin."
          : undefined
      }
    >
      <ProviderButtons providers={providers} next="/" />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void signup.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Username" hint="Your repos live at /username/repo.">
          <TextInput
            name="username"
            autoComplete="username"
            autoFocus
            required
            pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,38}"
          />
        </Field>
        <Field label="Email">
          <TextInput name="email" type="email" autoComplete="email" required />
        </Field>
        <Field
          label="Password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        >
          <TextInput
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            required
          />
        </Field>
        <FormError message={signup.error} />
        <Button variant="primary" className="w-full" disabled={signup.busy}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
