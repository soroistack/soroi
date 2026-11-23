import { api } from "../app/api";
import { refresh } from "../app/router";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function WorkspaceSettingsSection({ slug, name, repoCount }: { slug: string; name: string; repoCount: number }) {
  const save = useAction(async (form: HTMLFormElement) => {
    await api("PATCH", `/api/workspaces/${slug}`, { name: new FormData(form).get("name") });
    await refresh();
  });
  const del = useAction(async () => {
    await api("DELETE", `/api/workspaces/${slug}`);
    location.href = "/";
  });
  return (
    <div className="space-y-10">
      <section>
        <SectionHeader title="General" />
        <form
          className={`${panel} space-y-4 p-4 sm:p-5`}
          onSubmit={(e) => {
            e.preventDefault();
            save.run(e.currentTarget);
          }}
        >
          <Field label="Name" hint={`The path stays ${slug}, so clone URLs keep working.`}>
            <TextInput name="name" defaultValue={name} required {...noAutofill} />
          </Field>
          <FormError message={save.error} />
          <Button variant="primary" disabled={save.busy}>
            Save
          </Button>
        </form>
      </section>
      <section>
        <SectionHeader title="Delete workspace" description="Only an empty workspace can be deleted. Delete or move its repositories first." />
        <div className="space-y-3 rounded-panel border border-danger/40 bg-danger/5 p-4 sm:p-5">
          <FormError message={del.error} />
          <Button variant="danger" disabled={repoCount > 0 || del.busy} onClick={() => del.run()}>
            Delete this workspace
          </Button>
        </div>
      </section>
    </div>
  );
}
