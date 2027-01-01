import type { WorkspaceRef } from "~/features/accounts/accounts";
import { ImportPanel, PageHeader } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BATCH_SIZE, MAX_FILE_BYTES } from "~/features/import/imported-issue";
import { planIssues } from "~/features/import/plan-issues";
import { readIssueCsv } from "~/features/import/read-issue-csv";
import { canManage } from "~/features/workspaces/workspaces";
import { trpcClient, useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";

export function ImportPage({ workspace }: { workspace: WorkspaceRef }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  async function read(files: File[]) {
    const [picked] = files;
    if (!picked || files.length > 1) throw new Error("Choose one CSV file.");
    if (picked.size > MAX_FILE_BYTES)
      throw new Error("The file is bigger than 20 MB.");
    const file = readIssueCsv(await picked.text());
    const [board, known] = await Promise.all([
      queryClient.fetchQuery(trpc.workspaces.overview.queryOptions()),
      trpcClient.import.known.mutate({
        source: file.source,
        importIds: file.issues.map((issue) => issue.importId),
      }),
    ]);
    const plan = planIssues(file, board, known);
    return {
      counts: [
        { count: plan.created, one: "new issue", other: "new issues" },
        {
          count: plan.updated,
          one: "issue to update from the file",
          other: "issues to update from the file",
        },
      ],
      notes: plan.notes,
      skipped: plan.skipped,
      total: plan.issues.length,
      run: async (onProgress: (done: number) => void) => {
        try {
          for (let at = 0; at < plan.issues.length; at += BATCH_SIZE) {
            const issues = plan.issues.slice(at, at + BATCH_SIZE);
            await trpcClient.import.run.mutate({ source: file.source, issues });
            onProgress(at + issues.length);
          }
        } finally {
          await queryClient.invalidateQueries();
        }
        return [];
      },
    };
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 sm:px-8">
      <PageHeader
        title="Import issues"
        description={`Bring your issues from Linear or Jira into ${workspace.name}. You see what comes in before anything is saved.`}
      />
      {canManage(workspace.role) ? (
        <ImportPanel
          accept=".csv,text/csv"
          hint="A CSV export of Linear or Jira, up to 20 MB and 10,000 issues."
          read={read}
          finished={
            <Link to="/" className={buttonClasses("primary", "md")}>
              Open the board
            </Link>
          }
        />
      ) : (
        <p>Only owners and admins of the workspace can import issues.</p>
      )}
      <dl className="grid max-w-prose gap-5 text-sm">
        <div>
          <dt className="font-medium">From Linear</dt>
          <dd className="text-fg-muted">
            Open Settings, Administration, Import and export, then Export CSV.
          </dd>
        </div>
        <div>
          <dt className="font-medium">From Jira</dt>
          <dd className="text-fg-muted">
            Open the search for work items, pick your project, then Export, CSV
            with all fields. Jira gives at most 1,000 at a time: import the
            files one after another.
          </dd>
        </div>
        <div>
          <dt className="font-medium">A second import</dt>
          <dd className="text-fg-muted">
            Issues that came in before are updated, not doubled. Issues you
            changed here stay as they are.
          </dd>
        </div>
      </dl>
    </div>
  );
}
