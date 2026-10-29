import type { ProjectDetail } from "~/features/admin/admin-types";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateProjectSchema } from "~/features/project-pool/project-pool";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Switch } from "~/ui/Switch";

export function EditProjectForm({ project }: { project: ProjectDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const updateProject = useMutation(
    trpc.admin.projects.update.mutationOptions(),
  );
  const form = useForm({
    defaultValues: {
      projectId: project.id,
      name: project.name,
      maxWorkspaces: project.maxWorkspaces,
      acceptsWorkspaces: project.acceptsWorkspaces,
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: updateProjectSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        await updateProject.mutateAsync(value);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Saving failed. Try again.",
        );
        return;
      }
      await queryClient.invalidateQueries({ queryKey: trpc.admin.pathKey() });
      toast.success("Project saved.");
    },
  });

  return (
    <Card title="Settings">
      <form
        noValidate
        className="flex flex-col gap-4 sm:max-w-md"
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
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="maxWorkspaces">
          {(field) => (
            <Field
              label="Maximum workspaces"
              hint={`${project.workspaceCount} placed now. A lower limit only stops new placements.`}
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                type="number"
                inputMode="numeric"
                mono
                min={1}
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
        <form.Field name="acceptsWorkspaces">
          {(field) => (
            <Switch
              label="Accept new workspaces"
              checked={field.state.value}
              onCheckedChange={field.handleChange}
            />
          )}
        </form.Field>
        {formError ? <Alert>{formError}</Alert> : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className="self-start" loading={submitting}>
              Save project
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
