import type { RepoContext } from "../app/types";
import { noAutofill } from "../ui/noAutofill";
import { TextInput } from "../ui/TextInput";

// RefInput takes a branch, tag or commit SHA. The list suggests branches and tags, any SHA works too.
export function RefInput({ repo, name, label, defaultValue }: { repo: RepoContext; name: string; label: string; defaultValue: string }) {
  const listId = `refs-${name}`;
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-caption text-fg-muted">{label}</span>
      <TextInput name={name} list={listId} defaultValue={defaultValue} required className="font-mono text-xs" placeholder="branch, tag or SHA" {...noAutofill} />
      <datalist id={listId}>
        {[...repo.branches, ...repo.tags].map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </label>
  );
}
