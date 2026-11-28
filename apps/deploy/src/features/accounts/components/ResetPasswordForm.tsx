import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  PASSWORD_MIN_LENGTH,
  resetPasswordSchema,
} from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Without a token the link was invalid or expired. better-auth then redirects here with ?error.
export function ResetPasswordForm({ token }: { token: string | undefined }) {
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { password: "", confirmPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: resetPasswordSchema },
    onSubmit: async ({ value }) => {
      if (!token) return;
      setFormError(null);
      const { error } = await authClient.resetPassword({
        newPassword: value.password,
        token,
      });
      if (error) {
        setFormError(authErrorMessage(error));
        return;
      }
      await navigate({ to: "/sign-in", search: { reset: true } });
    },
  });

  if (!token) {
    return (
      <div className="flex flex-col gap-4">
        <Alert>This reset link is invalid or has expired.</Alert>
        <Link to="/forgot-password" className="text-fg hover:text-ion text-sm">
          Ask for a new link
        </Link>
      </div>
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
      <form.Field name="password">
        {(field) => (
          <Field
            label="New password"
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            error={field.state.meta.errors.map((issue) => issue?.message)}
          >
            <Input
              type="password"
              autoComplete="new-password"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="confirmPassword">
        {(field) => (
          <Field
            label="Repeat the new password"
            error={field.state.meta.errors.map((issue) => issue?.message)}
          >
            <Input
              type="password"
              autoComplete="new-password"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
      {formError ? <Alert>{formError}</Alert> : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" variant="primary" loading={submitting}>
            Set new password
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
