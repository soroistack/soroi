import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { TextInput } from "~/ui/TextInput";

export function NewWorkspacePage() {
  const trpc = useTRPC();
  const router = useRouter();
  // A new workspace opens on its members, to invite people next.
  const create = useMutation(
    trpc.workspaces.create.mutationOptions({
      onSuccess: (w) => router.navigate({ href: `/${w.slug}?tab=members` }),
    }),
  );
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display sm:text-title text-2xl font-medium tracking-tight">
        New workspace
      </h1>
      <p className="text-fg-muted mt-2 text-sm">
        A workspace holds a team's repositories and runners, like sunly/api.
        Your personal workspace stays as it is. You can switch between them in
        the top bar.
      </p>
      <form
        className="mt-8 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          create.mutate({
            slug: formText(f, "slug"),
            name: formText(f, "name"),
          });
        }}
      >
        <Field label="Path" hint="Used in URLs: a to z, 0 to 9 and dashes.">
          <TextInput
            name="slug"
            required
            autoFocus
            placeholder="sunly"
            pattern="[a-z0-9][a-z0-9\-]*"
            {...noAutofill}
          />
        </Field>
        <Field label="Name" hint="Optional. Shown in the workspace switcher.">
          <TextInput name="name" placeholder="Sunly" {...noAutofill} />
        </Field>
        <FormError message={create.error?.message ?? ""} />
        <Button variant="primary" disabled={create.isPending}>
          Create workspace
        </Button>
      </form>
    </div>
  );
}
