import { useState } from "react";
import { api } from "../app/api";
import { navigate } from "../app/router";
import type { PageOf, RemoteRepo } from "../app/types";
import { ImportSource } from "./ImportSource";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { TextInput } from "../ui/TextInput";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { Select } from "../ui/Select";
import { useAction } from "../ui/useAction";

export function NewRepoPage({ page }: { page: PageOf<"newRepo"> }) {
  const [importing, setImporting] = useState(false);
  const [remote, setRemote] = useState<RemoteRepo | null>(null);
  const create = useAction(async (form: FormData) => {
    const base = {
      namespace: form.get("namespace"),
      name: form.get("name"),
      description: form.get("description"),
      isPrivate: form.get("visibility") === "private",
    };
    const res = importing
      ? await api<{ url: string }>("POST", "/api/repos/import", {
          ...base,
          url: form.get("url"),
          token: form.get("token") ?? "",
          integrationId: Number(form.get("integrationId") ?? 0),
          mirror: form.get("mirror") === "on",
        })
      : await api<{ url: string }>("POST", "/api/repos", base);
    forgetRepos();
    navigate(res.url);
  });
  const namespaces = page.data.namespaces;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display text-2xl font-medium tracking-tight sm:text-title">New repository</h1>
      <div className="mt-6 flex gap-0.5 rounded-control border border-line bg-raised/40 p-0.5 text-sm">
        {[false, true].map((imp) => (
          <button
            key={String(imp)}
            type="button"
            onClick={() => setImporting(imp)}
            aria-pressed={importing === imp}
            className={`h-8 flex-1 cursor-pointer rounded-chip transition-colors ${importing === imp ? "bg-surface font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
          >
            {imp ? "Import" : "Empty repository"}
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
          <div className={`${panel} space-y-4 p-4 sm:p-5`}>
            <ImportSource integrations={page.data.integrations} onPick={setRemote} />
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" name="mirror" className="mt-0.5 size-4 cursor-pointer accent-accent" />
              <span>
                <span className="block font-medium">Keep it as a mirror</span>
                <span className="block text-xs text-fg-muted">Fetch new commits from the source on a timer. A mirror refuses pushes.</span>
              </span>
            </label>
          </div>
        )}
        <div className="flex items-end gap-2">
          <Field label="Workspace">
            <Select name="namespace" className="max-w-40" defaultValue={page.data.selected}>
              {namespaces.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Select>
          </Field>
          <span className="pb-2 font-display text-lg text-fg-subtle">/</span>
          <div className="flex-1">
            <Field label="Name">
              <TextInput
                key={remote?.fullName ?? ""}
                name="name"
                defaultValue={remote ? remote.fullName.split("/").pop() : undefined}
                required={!importing}
                autoFocus={!importing}
                placeholder={importing ? "Same as the source" : "my-project"}
                {...noAutofill}
              />
            </Field>
          </div>
        </div>
        <Field label="Description" hint="Optional.">
          <TextInput key={remote?.fullName ?? ""} name="description" defaultValue={remote?.description} {...noAutofill} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-fg">Visibility</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5 transition-colors hover:border-line-strong has-checked:border-accent/60 has-checked:bg-accent/5">
            <input type="radio" name="visibility" value="private" defaultChecked className="mt-0.5 size-4 cursor-pointer accent-accent" />
            <span>
              <span className="block text-sm font-medium">Private</span>
              <span className="block text-xs text-fg-muted">Only you and the people you add can see it.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5 transition-colors hover:border-line-strong has-checked:border-accent/60 has-checked:bg-accent/5">
            <input type="radio" name="visibility" value="public" className="mt-0.5 size-4 cursor-pointer accent-accent" />
            <span>
              <span className="block text-sm font-medium">Public</span>
              <span className="block text-xs text-fg-muted">Anyone can see and clone it. Only you and the people you add can push.</span>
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
