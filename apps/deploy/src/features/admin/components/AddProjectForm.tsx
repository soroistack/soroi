import type { HetznerProjectPurpose } from "~/features/project-pool/project-pool";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { addProjectSchema } from "~/features/project-pool/project-pool";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

const PURPOSE_ITEMS = [
  { value: "workspaces", label: "Workspaces", detail: "tenant resources" },
  { value: "backups", label: "Backups", detail: "storage boxes" },
  { value: "operator", label: "Operator", detail: "Orbit's own" },
] as const satisfies readonly {
  value: HetznerProjectPurpose;
  label: string;
  detail: string;
}[];

export function AddProjectForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const addProject = useMutation(trpc.admin.projects.add.mutationOptions());
  const form = useForm({
    defaultValues: {
      name: "",
      purpose: "workspaces" as HetznerProjectPurpose,
      maxWorkspaces: 50,
      acceptsWorkspaces: true,
      token: "",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: addProjectSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const project = await addProject.mutateAsync(value);
        await queryClient.invalidateQueries({
          queryKey: trpc.admin.pathKey(),
        });
        toast.success("Project added. Its token is stored encrypted.");
        await navigate({
          to: "/admin/projects/$projectId",
          params: { projectId: project.id },
        });
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Adding failed. Try again.",
        );
      }
    },
  });

  return (
    <Card
      brackets
      title="Add a Hetzner project"
      description="Create an API token with read and write access in the Hetzner Console. Orbit encrypts it and never shows it again."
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
        <form.Field name="name">
          {(field) => (
            <Field
              label="Name"
              hint="Use the project name from the Hetzner Console."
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
        <form.Field name="purpose">
          {(field) => (
            <Field label="Purpose">
              <Select
                items={PURPOSE_ITEMS}
                value={field.state.value}
                onValueChange={field.handleChange}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="maxWorkspaces">
          {(field) => (
            <Field
              label="Maximum workspaces"
              hint="Hetzner limits resources per project. Keep room for growth."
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
        <form.Field name="token">
          {(field) => (
            <Field
              label="API token"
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
            <Button
              type="submit"
              variant="primary"
              className="self-start"
              loading={submitting}
            >
              Add project
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Card>
  );
}
