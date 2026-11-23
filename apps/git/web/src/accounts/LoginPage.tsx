import { api } from "../app/api";
import type { PageOf } from "../app/types";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Link } from "../ui/Link";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";
import { AuthCard } from "./AuthCard";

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
      <form
        className="space-y-4"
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
      {page.data.oidcName && (
        <>
          <div className="my-4 flex items-center gap-3 text-xs text-faint">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
          <a
            href={`/login/oidc?next=${encodeURIComponent(page.data.next)}`}
            className="flex h-8 w-full items-center justify-center rounded-md border border-line-strong bg-panel text-sm font-medium hover:bg-hover"
          >
            Log in with {page.data.oidcName}
          </a>
        </>
      )}
    </AuthCard>
  );
}
