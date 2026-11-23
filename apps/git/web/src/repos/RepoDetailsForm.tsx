import { api } from "../app/api";
import { navigate, refresh } from "../app/router";
import type { RepoContext } from "../app/types";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { Select } from "../ui/Select";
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
        className={`${panel} space-y-4 p-4 sm:p-5`}
        onSubmit={(e) => {
          e.preventDefault();
          save.run(new FormData(e.currentTarget));
        }}
      >
        <Field label="Name" hint="Renaming changes the clone URL. Update your remotes after.">
          <TextInput name="name" defaultValue={repo.name} required {...noAutofill} />
        </Field>
        <Field label="Description">
          <TextInput name="description" defaultValue={repo.description} {...noAutofill} />
        </Field>
        {!repo.empty && (
          <Field label="Default branch" hint="New merge requests target it, and the repository page shows it.">
            <Select name="defaultBranch" defaultValue={repo.defaultBranch} className="self-start font-mono text-xs sm:max-w-xs">
              {repo.branches.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Visibility">
          <Select name="visibility" defaultValue={repo.isPrivate ? "private" : "public"} className="self-start">
            <option value="private">Private</option>
            <option value="public">Public</option>
          </Select>
        </Field>
        <FormError message={save.error} />
        <Button variant="primary" disabled={save.busy}>
          Save
        </Button>
      </form>
    </section>
  );
}
