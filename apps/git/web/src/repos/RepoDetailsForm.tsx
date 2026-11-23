import { api } from "../app/api";
import { navigate, refresh } from "../app/router";
import type { RepoContext } from "../app/types";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function RepoDetailsForm({ repo }: { repo: RepoContext }) {
  const save = useAction(async (form: FormData) => {
    const res = await api<{ url: string }>("PATCH", `/api/repos/${repo.namespace}/${repo.name}`, {
      name: form.get("name"),
      description: form.get("description"),
      isPrivate: form.get("visibility") === "private",
      ...(repo.empty ? {} : { defaultBranch: form.get("defaultBranch") }),
    });
    forgetRepos();
    if (res.url !== `/${repo.namespace}/${repo.name}`) navigate(res.url + "/settings", { replace: true });
    else await refresh();
  });

  return (
    <section>
      <SectionHeader title="General" />
      <form
        key={repo.id + repo.name}
        className="space-y-4 rounded-lg border border-line bg-panel p-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Name" hint="Renaming changes the clone URL. Update your remotes after.">
          <TextInput name="name" defaultValue={repo.name} required />
        </Field>
        <Field label="Description">
          <TextInput name="description" defaultValue={repo.description} />
        </Field>
        {!repo.empty && (
          <Field label="Default branch" hint="New merge requests target it, and the repository page shows it.">
            <select
              name="defaultBranch"
              defaultValue={repo.defaultBranch}
              className="h-8 rounded-md border border-line-strong bg-panel px-2 font-mono text-xs focus:border-accent focus:outline-none"
            >
              {repo.branches.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Visibility">
          <select
            name="visibility"
            defaultValue={repo.isPrivate ? "private" : "public"}
            className="h-8 rounded-md border border-line-strong bg-panel px-2 text-sm focus:border-accent focus:outline-none"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </Field>
        <FormError message={save.error} />
        <Button variant="primary" disabled={save.busy}>
          Save
        </Button>
      </form>
    </section>
  );
}
