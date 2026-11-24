import { useRouter } from "@tanstack/react-router";
import { safeNextPath } from "~/features/accounts/accounts";
import { logIn } from "~/features/accounts/auth-actions";
import { AuthCard } from "~/features/accounts/components/AuthCard";
import { ProviderButtons } from "~/features/accounts/components/ProviderButtons";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Link } from "~/ui/Link";
import { TextInput } from "~/ui/TextInput";
import { useAction } from "~/ui/use-action";

export function LoginForm({
  signupAllowed,
  next,
  providers,
  error,
}: {
  signupAllowed: boolean;
  next?: string;
  providers: { id: string; name: string }[];
  error: string;
}) {
  const router = useRouter();
  const login = useAction(async (form: FormData) => {
    const res = await logIn({
      data: {
        login: formText(form, "login"),
        password: formText(form, "password"),
        next,
      },
    });
    if (!res.ok) throw new Error(res.message);
    await router.invalidate();
    await router.navigate({ href: res.next });
  });
  return (
    <AuthCard
      title="Log in"
      subtitle={
        signupAllowed && (
          <>
            No account?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Sign up
            </Link>
          </>
        )
      }
    >
      <ProviderButtons providers={providers} next={safeNextPath(next)} />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void login.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Username or email">
          <TextInput name="login" autoComplete="username" autoFocus required />
        </Field>
        <Field label="Password">
          <TextInput
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        <FormError message={login.error || error} />
        <Button variant="primary" className="w-full" disabled={login.busy}>
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
