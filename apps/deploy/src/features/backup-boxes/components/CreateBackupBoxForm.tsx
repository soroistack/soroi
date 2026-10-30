import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createBackupBoxInput } from "~/features/backup-boxes/backup-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function CreateBackupBoxForm({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const create = useMutation(trpc.backupBoxes.create.mutationOptions());
  const form = useForm({
    defaultValues: {
      projectId,
      name: "orbit-pg-backups-1",
      type: "bx21",
      location: "fsn1",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: createBackupBoxInput },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        await create.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Ordering failed. Try again.",
        );
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.backupBoxes.list.queryKey({ projectId }),
      });
      toast.success("Box ordered. Add its host keys to start using it.");
    },
  });

  return (
    <Card
      title="Order a new Storage Box"
      description="Orbit pays for it monthly; tenants are not billed. SSH only, reachable only from inside Hetzner, daily snapshots on."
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
        {(["name", "type", "location"] as const).map((name) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <Field
                label={
                  name === "name"
                    ? "Name"
                    : name === "type"
                      ? "Type (e.g. bx11, bx21)"
                      : "Location (e.g. fsn1, hel1)"
                }
                error={field.state.meta.errors.map((issue) => issue?.message)}
              >
                <Input
                  mono
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
        ))}
        {formError ? <Alert>{formError}</Alert> : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button
              type="submit"
              variant="primary"
              className="self-start"
              loading={submitting}
            >
              Order box
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
