import { useState } from "react";
import { api } from "../app/api";
import { navigate } from "../app/router";
import type { PageOf } from "../app/types";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function NewRepoPage({ page }: { page: PageOf<"newRepo"> }) {
  const [importing, setImporting] = useState(false);
  const create = useAction(async (form: FormData) => {
    const base = {
      namespace: form.get("namespace"),
      name: form.get("name"),
      description: form.get("description"),
      isPrivate: form.get("visibility") === "private",
    };
    const res = importing
      ? await api<{ url: string }>("POST", "/api/repos/import", { ...base, url: form.get("url"), token: form.get("token"), mirror: form.get("mirror") === "on" })
      : await api<{ url: string }>("POST", "/api/repos", base);
    forgetRepos();
    navigate(res.url);
  });
  const namespaces = page.data.namespaces;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-lg font-semibold">New repository</h1>
      <div className="mt-4 flex gap-1 rounded-md border border-line bg-panel p-0.5 text-sm">
        {[false, true].map((imp) => (
          <button
            key={String(imp)}
            type="button"
            onClick={() => setImporting(imp)}
            className={`h-7 flex-1 rounded ${importing === imp ? "bg-hover font-medium text-fg" : "text-muted hover:text-fg"}`}
          >
            {imp ? "Import from URL" : "Empty repository"}
          </button>
        ))}
      </div>
      <form
        className="mt-6 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          create.run(new FormData(e.currentTarget));
        }}
      >
        {importing && (
          <div className="space-y-4 rounded-md border border-line bg-panel p-3">
            <Field label="Source URL" hint="An https Git URL, for example from GitHub or GitLab.">
              <TextInput name="url" type="url" required autoFocus placeholder="https://github.com/owner/repo.git" />
            </Field>
            <Field label="Access token" hint="Only for a private source. Used to fetch, and kept for a mirror.">
              <TextInput name="token" type="password" autoComplete="off" />
            </Field>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="mirror" className="mt-1 accent-accent" />
              <span>
                <span className="block font-medium">Keep it as a mirror</span>
                <span className="block text-xs text-muted">Fetch new commits from the source on a timer. A mirror refuses pushes.</span>
              </span>
            </label>
          </div>
        )}
        <div className="flex items-end gap-2">
          <Field label="Owner">
            <select
              name="namespace"
              className="h-8 rounded-md border border-line-strong bg-panel px-2 text-sm focus:border-accent focus:outline-none"
              defaultValue={namespaces[0]}
            >
              {namespaces.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
          <span className="pb-1.5 text-muted">/</span>
          <div className="flex-1">
            <Field label="Name">
              <TextInput name="name" required={!importing} autoFocus={!importing} placeholder={importing ? "Same as the source" : "my-project"} />
            </Field>
          </div>
        </div>
        <Field label="Description" hint="Optional.">
          <TextInput name="description" />
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-xs font-medium text-muted">Visibility</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-panel p-3 has-checked:border-accent">
            <input type="radio" name="visibility" value="private" defaultChecked className="mt-1 accent-accent" />
            <span>
              <span className="block text-sm font-medium">Private</span>
              <span className="block text-xs text-muted">Only you and the people you add can see it.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-panel p-3 has-checked:border-accent">
            <input type="radio" name="visibility" value="public" className="mt-1 accent-accent" />
            <span>
              <span className="block text-sm font-medium">Public</span>
              <span className="block text-xs text-muted">Anyone can see and clone it. Only you and the people you add can push.</span>
            </span>
          </label>
        </fieldset>
        <FormError message={create.error} />
        <Button variant="primary" disabled={create.busy}>
          {importing ? (create.busy ? "Importing" : "Import repository") : "Create repository"}
        </Button>
      </form>
    </div>
  );
}
