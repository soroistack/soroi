import { useRouter } from "@tanstack/react-router";
import { PASSWORD_MIN_LENGTH } from "~/features/accounts/accounts";
import { signUp } from "~/features/accounts/auth-actions";
import { AuthCard } from "~/features/accounts/components/AuthCard";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Link } from "~/ui/Link";
import { TextInput } from "~/ui/TextInput";
import { useAction } from "~/ui/use-action";

export function SignupForm({ allowed }: { allowed: boolean }) {
  const router = useRouter();
  const signup = useAction(async (form: FormData) => {
    const res = await signUp({
      data: {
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
      <AuthCard
        title="Sign-up is closed"
        subtitle="This Glance has its owner. Ask them to open sign-up."
      >
        <Link href="/login" className="text-accent text-sm hover:underline">
          Log in instead
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title="Create your account"
      subtitle={
        <>
          Have one?{" "}
          <Link href="/login" className="text-accent hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void signup.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Email">
          <TextInput
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
          />
        </Field>
        <Field
          label="Password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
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
