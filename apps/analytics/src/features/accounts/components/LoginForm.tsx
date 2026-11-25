import { useRouter } from "@tanstack/react-router";
import { logIn } from "~/features/accounts/auth-actions";
import { AuthCard } from "~/features/accounts/components/AuthCard";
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
}: {
  signupAllowed: boolean;
  next?: string;
}) {
  const router = useRouter();
  const login = useAction(async (form: FormData) => {
    const res = await logIn({
      data: {
        email: formText(form, "email"),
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
            No account yet?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Sign up
            </Link>
          </>
        )
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void login.run(new FormData(e.currentTarget));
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
        <Field label="Password">
          <TextInput
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        <FormError message={login.error} />
        <Button variant="primary" className="w-full" disabled={login.busy}>
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
