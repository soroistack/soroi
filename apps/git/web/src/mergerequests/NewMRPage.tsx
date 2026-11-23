import { api } from "../app/api";
import { navigate } from "../app/router";
import type { PageOf } from "../app/types";
import { CommitRow } from "../browse/CommitRow";
import { DiffFileView } from "../browse/DiffFileView";
import { DiffModeToggle } from "../browse/DiffModeToggle";
import { mrApi, mrUrl, newMrUrl } from "../browse/urls";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Link } from "../ui/Link";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { Select } from "../ui/Select";
import { TextArea } from "../ui/TextArea";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

// defaultTitle uses the commit subject for a one-commit branch, else the branch name in words.
function defaultTitle(source: string, subjects: string[]) {
  if (subjects.length === 1) return subjects[0];
  const words = source.replace(/^[a-z]+\//, "").replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function NewMRPage({ page }: { page: PageOf<"newMergeRequest"> }) {
  const { repo } = page;
  const { source, target, commits, diff, existing } = page.data;
  const create = useAction(async (form: FormData) => {
    const res = await api<{ url: string }>("POST", mrApi(repo), {
      title: form.get("title"),
      description: form.get("description"),
      sourceBranch: source,
      targetBranch: target,
    });
    navigate(res.url);
  });
  const pick = (s: string, t: string) => navigate(newMrUrl(repo, s, t), { replace: true });

  return (
    <div>
      <h2 className="font-display text-xl font-medium tracking-tight">New merge request</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        Merge
        <Select className="h-9 max-w-56 font-mono text-xs" value={source} onChange={(e) => pick(e.target.value, target)} aria-label="Source branch">
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </Select>
        into
        <Select className="h-9 max-w-56 font-mono text-xs" value={target} onChange={(e) => pick(source, e.target.value)} aria-label="Target branch">
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </Select>
      </div>

      {existing ? (
        <div className="mt-6">
          <EmptyState title="These branches already have an open merge request" icon="merge">
            <Link href={mrUrl(repo, existing)} className="text-accent hover:underline">
              Go to !{existing}
            </Link>
          </EmptyState>
        </div>
      ) : source === target || commits.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing to merge" icon="merge">
            {source === target ? "Pick two different branches." : `${source} has no commits that ${target} does not have.`}
          </EmptyState>
        </div>
      ) : (
        <>
          <form
            key={source + ">" + target}
            className={`${panel} mt-6 max-w-3xl space-y-4 p-4 sm:p-5`}
            onSubmit={(e) => {
              e.preventDefault();
              create.run(new FormData(e.currentTarget));
            }}
          >
            <Field label="Title">
              <TextInput name="title" required autoFocus defaultValue={defaultTitle(source, commits.map((c) => c.subject))} {...noAutofill} />
            </Field>
            <Field label="Description" hint="Optional. Say what changes and how to test it.">
              <TextArea name="description" rows={5} {...noAutofill} />
            </Field>
            <FormError message={create.error} />
            <Button variant="primary" disabled={create.busy}>
              Create merge request
            </Button>
          </form>

          <h3 className="mt-10 mb-3 text-base font-semibold">
            {commits.length} {commits.length === 1 ? "commit" : "commits"}
          </h3>
          <ul className={`${panel} divide-y divide-line overflow-hidden`}>
            {commits.map((c) => (
              <CommitRow key={c.sha} repo={repo} commit={c} />
            ))}
          </ul>
          {diff && (
            <div className="mt-6 space-y-4">
              <div className="flex justify-end">
                <DiffModeToggle />
              </div>
              {diff.files.map((f, i) => (
                <DiffFileView key={i} file={f} repo={repo} sha={source} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
