import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { slugFromName } from "~/features/projects/projects";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function NewProjectForm() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const create = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: (result) =>
        navigate({
          to: "/p/$project",
          params: { project: result.slug },
          search: {},
        }),
    }),
  );
  const effectiveSlug = slug ?? slugFromName(name);
  const fieldErrors = create.error?.data?.zodError?.fieldErrors;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-8">
      <h1 className="text-title font-semibold tracking-tight">New project</h1>
      <form
        className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-5 border p-6"
        action={() => create.mutate({ name, slug: effectiveSlug })}
      >
        <Field
          label="Name"
          htmlFor="name"
          hint="Usually the product's name."
          error={fieldErrors?.name?.[0]}
        >
          <Input
            id="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            autoFocus
          />
        </Field>
        <Field
          label="Address"
          htmlFor="slug"
          hint="AI clients use it to name the project."
          error={
            fieldErrors?.slug?.[0] ??
            (create.error && !fieldErrors ? create.error.message : null)
          }
        >
          <Input
            id="slug"
            value={effectiveSlug}
            onChange={(event) => setSlug(event.target.value)}
            className="font-mono"
            required
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending}
          className="self-start"
        >
          Create project
        </Button>
      </form>
    </main>
  );
}
