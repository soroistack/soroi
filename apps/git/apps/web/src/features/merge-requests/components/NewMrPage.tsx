import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CommitRow } from "~/features/browse/components/CommitRow";
import { DiffFileView } from "~/features/browse/components/DiffFileView";
import { DiffModeToggle } from "~/features/browse/components/DiffModeToggle";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { defaultTitle } from "~/features/merge-requests/merge-requests";
import { mrUrl, newMrUrl } from "~/features/merge-requests/urls";
import { useMrRefresh } from "~/features/merge-requests/use-mr-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { EmptyState } from "~/ui/EmptyState";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { Link } from "~/ui/Link";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { Select } from "~/ui/Select";
import { TextArea } from "~/ui/TextArea";
import { TextInput } from "~/ui/TextInput";

interface Props {
  ns: string;
  name: string;
  source: string;
  target: string;
}

export function NewMrPage({
  ns,
  name,
  source: asked,
  target: askedTarget,
}: Props) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const navigate = useNavigate();
  const refresh = useMrRefresh();
  const { data } = useSuspenseQuery(
    trpc.mergeRequests.draft.queryOptions({
      ns,
      name,
      source: asked,
      target: askedTarget,
    }),
  );
  const { source, target, commits, diff, existing } = data;
  const create = useMutation(
    trpc.mergeRequests.create.mutationOptions({
      onSuccess: async (res) => {
        await refresh();
        await navigate({ href: mrUrl(repo, res.number) });
      },
    }),
  );
  const pick = (s: string, t: string) =>
    void navigate({ href: newMrUrl(repo, s, t), replace: true });

  return (
    <div>
      <h2 className="font-display text-xl font-medium tracking-tight">
        New merge request
      </h2>
      <div className="text-fg-muted mt-4 flex flex-wrap items-center gap-2 text-sm">
        Merge
        <Select
          className="h-9 max-w-56 font-mono text-xs"
          value={source}
          onChange={(e) => pick(e.target.value, target)}
          aria-label="Source branch"
        >
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </Select>
        into
        <Select
          className="h-9 max-w-56 font-mono text-xs"
          value={target}
          onChange={(e) => pick(source, e.target.value)}
          aria-label="Target branch"
        >
          {repo.branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </Select>
      </div>

      {existing ? (
        <div className="mt-6">
          <EmptyState
            title="These branches already have an open merge request"
            icon="merge"
          >
            <Link
              href={mrUrl(repo, existing)}
              className="text-accent hover:underline"
            >
              Go to !{existing}
            </Link>
          </EmptyState>
        </div>
      ) : source === target || commits.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing to merge" icon="merge">
            {source === target
              ? "Pick two different branches."
              : `${source} has no commits that ${target} does not have.`}
          </EmptyState>
        </div>
      ) : (
        <>
          <form
            key={`${source}>${target}`}
            className={`${panel} mt-6 max-w-3xl space-y-4 p-4 sm:p-5`}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              create.mutate({
                ns,
                name,
                title: formText(form, "title"),
                description: formText(form, "description"),
                sourceBranch: source,
                targetBranch: target,
              });
            }}
          >
            <Field label="Title">
              <TextInput
                name="title"
                required
                autoFocus
                defaultValue={defaultTitle(
                  source,
                  commits.map((c) => c.subject),
                )}
                {...noAutofill}
              />
            </Field>
            <Field
              label="Description"
              hint="Optional. Say what changes and how to test it."
            >
              <TextArea name="description" rows={5} {...noAutofill} />
            </Field>
            <FormError message={create.error?.message ?? ""} />
            <Button variant="primary" disabled={create.isPending}>
              Create merge request
            </Button>
          </form>

          <h3 className="mt-10 mb-3 text-base font-semibold">
            {commits.length} {commits.length === 1 ? "commit" : "commits"}
          </h3>
          <ul className={`${panel} divide-line divide-y overflow-hidden`}>
            {commits.map((c) => (
              <CommitRow key={c.sha} repo={repo} commit={c} />
            ))}
          </ul>
          {diff && (
            <div className="mt-6 space-y-4">
              <div className="flex justify-end">
                <DiffModeToggle />
              </div>
              {diff.files.map((f) => (
                <DiffFileView
                  key={`${f.oldPath}:${f.newPath}`}
                  file={f}
                  repo={repo}
                  sha={source}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
