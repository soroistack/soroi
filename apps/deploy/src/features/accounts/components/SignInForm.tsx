import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { signInSchema } from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function SignInForm({ redirect }: { redirect: string }) {
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: signInSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const { error } = await authClient.signIn.email(value);
      if (error) {
        setFormError(authErrorMessage(error));
        return;
      }
      // /oauth/authorize is a server route, so the browser must load it.
      await navigate({
        href: redirect,
        replace: true,
        reloadDocument: redirect.startsWith("/oauth/"),
      });
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="email">
        {(field) => (
          <Field
            label="Email"
            error={field.state.meta.errors.map((issue) => issue?.message)}
          >
            <Input
              type="email"
              autoComplete="email"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <Field
            label="Password"
            error={field.state.meta.errors.map((issue) => issue?.message)}
          >
            <Input
              type="password"
              autoComplete="current-password"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
      <Link
        to="/forgot-password"
        className="text-fg-muted hover:text-fg self-end text-[0.8125rem]"
      >
        Forgot your password?
      </Link>
      {formError ? <Alert>{formError}</Alert> : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" variant="primary" loading={submitting}>
            Sign in
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
