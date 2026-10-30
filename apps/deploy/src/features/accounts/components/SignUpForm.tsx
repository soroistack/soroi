import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import {
  PASSWORD_MIN_LENGTH,
  signUpSchema,
} from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Calls onSignedUp with the email once better-auth has sent the confirmation link.
export function SignUpForm({
  callbackURL,
  onSignedUp,
}: {
  // Where the confirmation link lands, from verifyEmailCallback().
  callbackURL: string;
  onSignedUp: (email: string) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: signUpSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const { error } = await authClient.signUp.email({
        ...value,
        callbackURL,
      });
      if (error) {
        setFormError(authErrorMessage(error));
        return;
      }
      onSignedUp(value.email);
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
      <form.Field name="name">
        {(field) => (
          <Field
            label="Name"
            error={field.state.meta.errors.map((issue) => issue?.message)}
          >
            <Input
              autoComplete="name"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </Field>
        )}
      </form.Field>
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
      {formError ? <Alert>{formError}</Alert> : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" variant="primary" loading={submitting}>
            Create account
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
