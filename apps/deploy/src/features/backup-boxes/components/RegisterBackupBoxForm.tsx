import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { registerBackupBoxInput } from "~/features/backup-boxes/backup-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

export function RegisterBackupBoxForm({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const register = useMutation(trpc.backupBoxes.register.mutationOptions());
  const form = useForm({
    defaultValues: { projectId, hetznerId: Number.NaN, hostKeys: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: registerBackupBoxInput },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        await register.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Adding failed. Try again.",
        );
        return;
      }
      formApi.reset();
      await queryClient.invalidateQueries({
        queryKey: trpc.backupBoxes.list.queryKey({ projectId }),
      });
      toast.success("Backup box added. Daily snapshots are on.");
    },
  });

  return (
    <Card
      title="Add an existing Storage Box"
      description="A box made in the Hetzner Console in this project. Orbit turns on daily snapshots and starts placing app servers on it."
    >
      <form
        noValidate
        autoComplete="off"
        className="flex flex-col gap-4 sm:max-w-xl"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="hetznerId">
          {(field) => (
            <Field
              label="Storage Box ID"
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                type="number"
                inputMode="numeric"
                mono
                name={field.name}
                value={Number.isNaN(field.state.value) ? "" : field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) =>
                  field.handleChange(event.target.valueAsNumber)
                }
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="hostKeys">
          {(field) => (
            <Field
              label="SSH host keys"
              hint="Run ssh-keyscan -p 23 uXXXXX.your-storagebox.de on a Hetzner server and paste the output. Agents accept only these keys."
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Textarea
                mono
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
            <Button
              type="submit"
              variant="primary"
              className="self-start"
              loading={submitting}
            >
              Add box
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
