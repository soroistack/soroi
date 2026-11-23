import { api } from "../app/api";
import { navigate } from "../app/router";
import type { PageOf } from "../app/types";
import { CommitRow } from "../browse/CommitRow";
import { DiffFileView } from "../browse/DiffFileView";
import { mrApi, mrUrl, newMrUrl } from "../browse/urls";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { Link } from "../ui/Link";
import { TextArea } from "../ui/TextArea";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

const select = "h-8 max-w-56 rounded-md border border-line-strong bg-panel px-2 font-mono text-xs focus:border-accent focus:outline-none";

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
      <h2 className="text-base font-semibold">New merge request</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        Merge
        <select className={select} value={source} onChange={(e) => pick(e.target.value, target)} aria-label="Source branch">
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        into
        <select className={select} value={target} onChange={(e) => pick(source, e.target.value)} aria-label="Target branch">
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </div>

      {existing ? (
        <div className="mt-5">
          <EmptyState title="These branches already have an open merge request">
            <Link href={mrUrl(repo, existing)} className="text-accent hover:underline">
              Go to !{existing}
            </Link>
          </EmptyState>
        </div>
      ) : source === target || commits.length === 0 ? (
        <div className="mt-5">
          <EmptyState title="Nothing to merge">
            {source === target ? "Pick two different branches." : `${source} has no commits that ${target} does not have.`}
          </EmptyState>
        </div>
      ) : (
        <>
          <form
            key={source + ">" + target}
            className="mt-5 max-w-3xl space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              create.run(new FormData(e.currentTarget));
            }}
          >
            <Field label="Title">
              <TextInput name="title" required autoFocus defaultValue={defaultTitle(source, commits.map((c) => c.subject))} />
            </Field>
            <Field label="Description" hint="Optional. Say what changes and how to test it.">
              <TextArea name="description" rows={5} />
            </Field>
            <FormError message={create.error} />
            <Button variant="primary" disabled={create.busy}>
              Create merge request
            </Button>
          </form>

          <h3 className="mt-8 mb-2 text-sm font-semibold">
            {commits.length} {commits.length === 1 ? "commit" : "commits"}
          </h3>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
            {commits.map((c) => (
              <CommitRow key={c.sha} repo={repo} commit={c} />
            ))}
          </ul>
          {diff && (
            <div className="mt-6 space-y-4">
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
