import { api } from "../app/api";
import type { PageOf } from "../app/types";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Link } from "../ui/Link";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";
import { AuthCard } from "./AuthCard";
import { ProviderButtons } from "./ProviderButtons";

export function LoginPage({ page }: { page: PageOf<"login"> }) {
  const login = useAction(async (form: FormData) => {
    await api("POST", "/api/login", { login: form.get("login"), password: form.get("password") });
    location.href = page.data.next;
  });
  return (
    <AuthCard
      title="Log in"
      subtitle={
        page.data.signupAllowed && (
          <>
            No account?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Sign up
            </Link>
          </>
        )
      }
    >
      <div className="mb-5">
        <ProviderButtons providers={page.data.providers} next={page.data.next} />
      </div>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          login.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Username or email">
          <TextInput name="login" autoComplete="username" autoFocus required />
        </Field>
        <Field label="Password">
          <TextInput name="password" type="password" autoComplete="current-password" required />
        </Field>
        <FormError message={login.error || page.data.error} />
        <Button variant="primary" className="w-full" disabled={login.busy}>
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
