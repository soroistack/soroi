import type { RemoteRepo } from "~/features/integrations/integrations";
import type { ImportModeValue } from "~/features/linked/components/ImportMode";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ImportSource } from "~/features/integrations/components/ImportSource";
import { ImportMode } from "~/features/linked/components/ImportMode";
import { forgetRepos } from "~/features/palette/store";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

const choice =
  "flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5 transition-colors hover:border-line-strong has-checked:border-accent/60 has-checked:bg-accent/5";

export function NewRepoForm({ workspace }: { workspace?: string }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);
  const [remote, setRemote] = useState<RemoteRepo | null>(null);
  const [mode, setMode] = useState<ImportModeValue>("copy");
  const { data: namespaces } = useSuspenseQuery(
    trpc.repos.namespaces.queryOptions(),
  );
  const { data: integrations } = useSuspenseQuery(
    trpc.integrations.list.queryOptions(),
  );
  const onSuccess = async ({ url }: { url: string }) => {
    forgetRepos();
    await queryClient.invalidateQueries({
      queryKey: trpc.repos.mine.queryKey(),
    });
    await router.navigate({ href: url });
  };
  const create = useMutation(trpc.repos.create.mutationOptions({ onSuccess }));
  const imported = useMutation(
    trpc.mirrors.import.mutationOptions({ onSuccess }),
  );
  const busy = create.isPending || imported.isPending;
  const error = (importing ? imported.error : create.error)?.message ?? "";
  // A repository picked from a connected account can be linked. Other URLs can only be copied or mirrored.
  const picked = importing && remote ? remote : null;
  const linking = picked !== null && mode === "link";

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display sm:text-title text-2xl font-medium tracking-tight">
        New repository
      </h1>
      <div className="rounded-control border-line bg-raised/40 mt-6 flex gap-0.5 border p-0.5 text-sm">
        {[false, true].map((imp) => (
          <button
            key={String(imp)}
            type="button"
            onClick={() => setImporting(imp)}
            aria-pressed={importing === imp}
            className={`rounded-chip h-8 flex-1 cursor-pointer transition-colors ${importing === imp ? "bg-surface text-fg font-medium shadow-sm" : "text-fg-muted hover:text-fg"}`}
          >
            {imp ? "Import" : "Empty repository"}
          </button>
        ))}
      </div>
      <form
        className="mt-6 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const base = {
            namespace: formText(form, "namespace"),
            name: formText(form, "name"),
            description: formText(form, "description"),
            isPrivate: form.get("visibility") === "private",
          };
          if (!importing) {
            create.mutate(base);
            return;
          }
          imported.mutate({
            ...base,
            url: formText(form, "url"),
            token: formText(form, "token"),
            integrationId: Number(formText(form, "integrationId") || 0),
            mirror: picked ? mode === "mirror" : form.get("mirror") === "on",
            link: linking,
          });
        }}
      >
        {importing && (
          <div className={`${panel} space-y-4 p-4 sm:p-5`}>
            <ImportSource integrations={integrations} onPick={setRemote} />
            {picked ? (
              <ImportMode
                provider={picked.provider}
                value={mode}
                onChange={setMode}
              />
            ) : (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  name="mirror"
                  className="accent-accent mt-0.5 size-4 cursor-pointer"
                />
                <span>
                  <span className="block font-medium">Keep it as a mirror</span>
                  <span className="text-fg-muted block text-xs">
                    Fetch new commits from the source on a timer. A mirror
                    refuses pushes.
                  </span>
                </span>
              </label>
            )}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Field label="Workspace">
            <Select
              name="namespace"
              className="max-w-40"
              defaultValue={
                workspace && namespaces.includes(workspace)
                  ? workspace
                  : namespaces[0]
              }
            >
              {namespaces.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Select>
          </Field>
          <span className="font-display text-fg-subtle pb-2 text-lg">/</span>
          <div className="flex-1">
            <Field label="Name">
              <TextInput
                key={remote?.fullName ?? ""}
                name="name"
                defaultValue={
                  remote ? remote.fullName.split("/").pop() : undefined
                }
                required={!importing}
                autoFocus={!importing}
                placeholder={importing ? "Same as the source" : "my-project"}
                {...noAutofill}
              />
            </Field>
          </div>
        </div>
        <Field label="Description" hint="Optional.">
          <TextInput
            key={remote?.fullName ?? ""}
            name="description"
            defaultValue={remote?.description}
            {...noAutofill}
          />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-fg mb-1.5 text-sm font-medium">
            Visibility
          </legend>
          <label className={choice}>
            <input
              type="radio"
              name="visibility"
              value="private"
              defaultChecked
              className="accent-accent mt-0.5 size-4 cursor-pointer"
            />
            <span>
              <span className="block text-sm font-medium">Private</span>
              <span className="text-fg-muted block text-xs">
                Only you and the people you add can see it.
              </span>
            </span>
          </label>
          <label className={choice}>
            <input
              type="radio"
              name="visibility"
              value="public"
              className="accent-accent mt-0.5 size-4 cursor-pointer"
            />
            <span>
              <span className="block text-sm font-medium">Public</span>
              <span className="text-fg-muted block text-xs">
                Anyone can see and clone it. Only you and the people you add can
                push.
              </span>
            </span>
          </label>
        </fieldset>
        <FormError message={error} />
        <Button variant="primary" disabled={busy}>
          {linking
            ? imported.isPending
              ? "Linking"
              : "Link repository"
            : importing
              ? imported.isPending
                ? "Importing"
                : "Import repository"
              : "Create repository"}
        </Button>
      </form>
    </div>
  );
}
