import type { BackupBoxListRow } from "~/features/backup-boxes/backup-box-types";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateBackupBoxInput } from "~/features/backup-boxes/backup-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Switch } from "~/ui/Switch";
import { Textarea } from "~/ui/Textarea";

export function BackupBoxSettingsForm({
  projectId,
  box,
}: {
  projectId: string;
  box: BackupBoxListRow;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const update = useMutation(trpc.backupBoxes.update.mutationOptions());
  const form = useForm({
    defaultValues: {
      boxId: box.id,
      hostKeys: box.hostKeys.join("\n"),
      acceptsAccounts: box.acceptsAccounts,
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: updateBackupBoxInput },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        await update.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Saving failed. Try again.",
        );
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.backupBoxes.list.queryKey({ projectId }),
      });
      toast.success("Saved. New setups pin these host keys.");
    },
  });

  return (
    <form
      noValidate
      autoComplete="off"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="hostKeys">
        {(field) => (
          <Field
            label="SSH host keys"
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
      <form.Field name="acceptsAccounts">
        {(field) => (
          <Switch
            label="Place new app servers here"
            checked={field.state.value}
            onCheckedChange={field.handleChange}
          />
        )}
      </form.Field>
      {formError ? <Alert>{formError}</Alert> : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" className="self-start" loading={submitting}>
            Save
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
