import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { shortStamp } from "~/features/clock/format";
import { NewMailButton } from "~/features/compose/components/NewMailButton";
import { useSession } from "~/features/session/components/use-session";
import { FolderSelect } from "~/features/threads/components/FolderSelect";
import { useTRPC } from "~/platform/trpc-client";

export function DraftList() {
  const trpc = useTRPC();
  const { timeZone } = useSession();
  const { data: drafts } = useSuspenseQuery(trpc.drafts.list.queryOptions());
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-3 py-6 sm:px-6">
        <PageHeader
          title="Drafts"
          actions={
            <span className="flex items-center gap-2 lg:hidden">
              <FolderSelect />
              <NewMailButton size="sm" />
            </span>
          }
        />
        <ul className="flex flex-col gap-0.5">
          {drafts.map((draft) => (
            <li key={draft.id}>
              <Link
                to="/mail/drafts/$draftId"
                params={{ draftId: draft.id }}
                className="hover:bg-raised/60 rounded-control flex flex-col px-3 py-2.5 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {draft.content.subject || "No subject"}
                  </span>
                  <span className="text-fg-subtle text-2xs font-mono">
                    {shortStamp(draft.updatedAt, timeZone)}
                  </span>
                </span>
                <span className="text-fg-subtle truncate text-sm">
                  {draft.content.to
                    ? `To ${draft.content.to}`
                    : "Nobody gets it yet"}
                </span>
              </Link>
            </li>
          ))}
          {drafts.length === 0 ? (
            <li className="text-fg-subtle px-3 py-8 text-sm">No drafts.</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
