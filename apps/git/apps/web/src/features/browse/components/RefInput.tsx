import type { RepoHeader } from "~/features/browse/browse";
import { noAutofill } from "~/ui/no-autofill";
import { TextInput } from "~/ui/TextInput";

// Takes a branch, tag or commit SHA. The list suggests branches and tags, and any SHA works too.
export function RefInput({
  repo,
  name,
  label,
  defaultValue,
}: {
  repo: RepoHeader;
  name: string;
  label: string;
  defaultValue: string;
}) {
  const listId = `refs-${name}`;
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-caption text-fg-muted">{label}</span>
      <TextInput
        name={name}
        list={listId}
        defaultValue={defaultValue}
        required
        className="font-mono text-xs"
        placeholder="branch, tag or SHA"
        {...noAutofill}
      />
      <datalist id={listId}>
        {[...repo.branches, ...repo.tags].map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </label>
  );
}
