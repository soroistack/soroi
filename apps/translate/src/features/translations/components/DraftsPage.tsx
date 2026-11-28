import type { DraftRow } from "~/features/translations/translation-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { DraftGroup } from "~/features/translations/components/DraftGroup";
import { PublishDraftsDialog } from "~/features/translations/components/PublishDraftsDialog";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/drafts");

function groupDrafts(drafts: DraftRow[]) {
  const groups = new Map<string, DraftRow[]>();
  for (const draft of drafts)
    groups.set(draft.draftGroup, [
      ...(groups.get(draft.draftGroup) ?? []),
      draft,
    ]);
  return [...groups];
}

export function DraftsPage() {
  const trpc = useTRPC();
  const { project } = route.useParams();
  const { data: drafts } = useSuspenseQuery(
    trpc.translations.drafts.queryOptions({ project }),
  );
  const groups = groupDrafts(drafts);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="text-fg-muted max-w-prose text-sm">
          Drafts are texts for a coming release.{" "}
          <code className="text-fg font-mono">translate pull</code> keeps
          writing the live texts, so the app does not change until you publish.
          A branch can preview them with{" "}
          <code className="text-fg font-mono">translate pull --drafts</code>.
        </p>
        {groups.length > 1 ? (
          <PublishDraftsDialog
            slug={project}
            group={null}
            count={drafts.length}
          />
        ) : null}
      </div>
      {drafts.length === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-2 border border-dashed p-8">
          <p className="font-medium">No drafts</p>
          <p className="text-fg-muted text-sm">
            On{" "}
            <Link
              to="/p/$project"
              params={{ project }}
              className="text-plasma hover:underline"
            >
              Texts
            </Link>
            , pick a key and switch its editor to Draft for a release. Agents
            can send drafts over MCP too.
          </p>
        </div>
      ) : (
        groups.map(([group, rows]) => (
          <DraftGroup key={group} slug={project} group={group} rows={rows} />
        ))
      )}
    </main>
  );
}
