import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { changeNameSchema } from "~/features/accounts/accounts";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function ProfileSettings({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: changeNameSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const { error } = await authClient.updateUser({ name: value.name });
      if (error) {
        setFormError(authErrorMessage(error));
        return;
      }
      toast.success("Name saved.");
      await router.invalidate();
    },
  });

  return (
    <Card title="Profile" description={`Signed in as ${email}.`}>
      <form
        noValidate
        className="flex flex-col gap-4 sm:max-w-sm"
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
        {formError ? <Alert>{formError}</Alert> : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className="self-start" loading={submitting}>
              Save name
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
