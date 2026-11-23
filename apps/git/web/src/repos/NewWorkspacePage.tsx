import { api } from "../app/api";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function NewWorkspacePage() {
  const create = useAction(async (form: FormData) => {
    const w = await api<{ slug: string }>("POST", "/api/workspaces", { slug: form.get("slug"), name: form.get("name") });
    location.href = `/${w.slug}?tab=members`;
  });
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display text-2xl font-medium tracking-tight sm:text-title">New workspace</h1>
      <p className="mt-2 text-sm text-fg-muted">
        A workspace holds a team's repositories and runners, like sunly/api. Your personal workspace stays as it is. You can switch between them in the top bar.
      </p>
      <form
        className="mt-8 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          create.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Path" hint="Used in URLs: a to z, 0 to 9 and dashes.">
          <TextInput name="slug" required autoFocus placeholder="sunly" pattern="[a-z0-9][a-z0-9\-]*" {...noAutofill} />
        </Field>
        <Field label="Name" hint="Optional. Shown in the workspace switcher.">
          <TextInput name="name" placeholder="Sunly" {...noAutofill} />
        </Field>
        <FormError message={create.error} />
        <Button variant="primary" disabled={create.busy}>
          Create workspace
        </Button>
      </form>
    </div>
  );
}
