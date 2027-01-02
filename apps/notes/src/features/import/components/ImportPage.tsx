import { buttonVariants, ImportPanel, PageHeader } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { NoWorkspace } from "~/features/access/components/NoWorkspace";
import { planPages } from "~/features/import/plan-pages";
import { readNotesFiles } from "~/features/import/read-notes-files";
import { runImport } from "~/features/import/run-import";
import { trpcClient } from "~/platform/trpc-client";

export function ImportPage() {
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });

  async function read(picked: File[]) {
    const files = await readNotesFiles(picked);
    const known = await trpcClient.import.known.mutate({
      importIds: files.pages.map((page) => page.importId),
    });
    const plan = planPages(files, known);
    const created = plan.pages.filter((page) => page.isNew).length;
    return {
      counts: [
        { count: created, one: "new page", other: "new pages" },
        {
          count: plan.pages.length - created,
          one: "page to update from the files",
          other: "pages to update from the files",
        },
        { count: plan.images, one: "image", other: "images" },
      ],
      notes: plan.notes,
      skipped: plan.skipped,
      total: plan.pages.length,
      run: (onProgress: (done: number) => void) =>
        runImport(plan.pages, files.images, onProgress).finally(() =>
          queryClient.invalidateQueries(),
        ),
    };
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-10 sm:py-10">
      {session.workspace ? (
        <>
          <PageHeader
            title="Import pages"
            description={`Bring your notes as Markdown into ${session.workspace.name}. You see what comes in before anything is saved.`}
          />
          <ImportPanel
            accept=".zip,.md,.markdown"
            folder
            hint="A folder of Markdown files, one .md file, or a zip up to 200 MB."
            read={read}
            finished={
              <Link to="/" className={buttonVariants({ variant: "primary" })}>
                Open pages
              </Link>
            }
          />
          <dl className="grid max-w-prose gap-5 text-sm">
            <div>
              <dt className="font-medium">From Notion</dt>
              <dd className="text-fg-muted">
                Open Settings, General, Export all workspace content, and pick
                Markdown and CSV. For one page, use Export in its menu with
                subpages on. Choose the zip here.
              </dd>
            </div>
            <div>
              <dt className="font-medium">From Obsidian</dt>
              <dd className="text-fg-muted">
                Choose the folder of your vault. Links between notes and images
                in them keep working.
              </dd>
            </div>
            <div>
              <dt className="font-medium">A second import</dt>
              <dd className="text-fg-muted">
                Pages that came in before are updated, not doubled. Pages you
                changed here stay as they are.
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <NoWorkspace />
      )}
    </div>
  );
}
