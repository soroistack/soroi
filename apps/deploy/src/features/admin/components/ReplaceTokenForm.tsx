import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { replaceProjectTokenSchema } from "~/features/project-pool/project-pool";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function ReplaceTokenForm({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const [formError, setFormError] = useState<string | null>(null);
  const replaceToken = useMutation(
    trpc.admin.projects.replaceToken.mutationOptions(),
  );
  const form = useForm({
    defaultValues: { projectId, token: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: replaceProjectTokenSchema },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        await replaceToken.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Replacing failed. Try again.",
        );
        return;
      }
      formApi.reset();
      toast.success("Token replaced.");
    },
  });

  return (
    <Card
      title="API token"
      description="The token is stored encrypted and is never shown. Paste a new one to rotate it."
    >
      <form
        noValidate
        autoComplete="off"
        className="flex flex-col gap-4 sm:max-w-md"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="token">
          {(field) => (
            <Field
              label="New API token"
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                type="password"
                mono
                autoComplete="off"
                spellCheck={false}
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
              Replace token
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
