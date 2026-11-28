import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  canManageWorkspace,
  renameWorkspaceSchema,
} from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function WorkspaceSettings() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const { current } = data;
  const [formError, setFormError] = useState<string | null>(null);
  const rename = useMutation(trpc.workspaces.rename.mutationOptions());
  const editable =
    canManageWorkspace(current.role) && current.status === "active";
  const form = useForm({
    defaultValues: { name: current.name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: renameWorkspaceSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        await rename.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Rename failed. Try again.",
        );
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.workspaces.me.queryKey(),
      });
      toast.success("Workspace renamed.");
    },
  });

  return (
    <Card
      title="Workspace"
      description="Your servers, databases and invoices live in this workspace."
      actions={
        current.status === "suspended" ? (
          <Badge tone="danger">Suspended</Badge>
        ) : (
          <Badge>{current.role}</Badge>
        )
      }
    >
      {current.status === "suspended" ? (
        <Alert>
          This workspace is suspended. You can view it but not change it.
          Contact support to restore it.
        </Alert>
      ) : null}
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
              label="Workspace name"
              disabled={!editable}
              hint={
                editable ? undefined : "Only owners and admins can rename it."
              }
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        {formError ? <Alert>{formError}</Alert> : null}
        {editable ? (
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" className="self-start" loading={submitting}>
                Rename workspace
              </Button>
            )}
          </form.Subscribe>
        ) : null}
      </form>
    </Card>
  );
}
