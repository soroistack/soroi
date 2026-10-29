import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { forgotPasswordSchema } from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function ForgotPasswordForm() {
  const [result, setResult] = useState<
    { ok: true } | { ok: false; message: string } | null
  >(null);
  const form = useForm({
    defaultValues: { email: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: forgotPasswordSchema },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.requestPasswordReset({
        email: value.email,
        redirectTo: "/reset-password",
      });
      setResult(
        error ? { ok: false, message: authErrorMessage(error) } : { ok: true },
      );
    },
  });

  if (result?.ok) {
    return (
      <Alert tone="info">
        If an account uses this email, a reset link is on its way. It works for
        one hour.
      </Alert>
    );
  }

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
      {result ? <Alert>{result.message}</Alert> : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" variant="primary" loading={submitting}>
            Send reset link
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
