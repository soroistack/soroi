import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import {
  changePasswordSchema,
  PASSWORD_MIN_LENGTH,
} from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function PasswordSettings() {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: changePasswordSchema },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      const { error } = await authClient.changePassword({
        ...value,
        revokeOtherSessions: true,
      });
      if (error) {
        setFormError(authErrorMessage(error));
        return;
      }
      formApi.reset();
      toast.success("Password changed. Other devices are signed out.");
    },
  });

  return (
    <Card
      title="Password"
      description="Changing it signs you out on every other device."
    >
      <form
        noValidate
        className="flex flex-col gap-4 sm:max-w-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="currentPassword">
          {(field) => (
            <Field
              label="Current password"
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
        <form.Field name="newPassword">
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
        {formError ? <Alert>{formError}</Alert> : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className="self-start" loading={submitting}>
              Change password
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
