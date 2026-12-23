import { useSuspenseQuery } from "@tanstack/react-query";
import { Archive, Inbox, PencilLine, Send, Tag, Trash2 } from "lucide-react";
import { NewMailButton } from "~/features/compose/components/NewMailButton";
import { FolderLink } from "~/features/threads/components/FolderLink";
import { FOLDERS } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

const ICONS = { inbox: Inbox, sent: Send, archive: Archive, trash: Trash2 };

export function FolderBar() {
  const trpc = useTRPC();
  const { data: counts } = useSuspenseQuery(trpc.threads.counts.queryOptions());
  const { data: labels } = useSuspenseQuery(trpc.threads.labels.queryOptions());
  return (
    <nav
      aria-label="Folders"
      className="hidden w-52 shrink-0 flex-col gap-0.5 overflow-y-auto px-3 py-4 lg:flex"
    >
      <NewMailButton className="mb-4 w-full" />
      {FOLDERS.map((folder) => (
        <FolderLink
          key={folder.id}
          to="/mail"
          search={folder.id === "inbox" ? {} : { folder: folder.id }}
          icon={ICONS[folder.id]}
          count={folder.id === "inbox" ? counts.unread : 0}
        >
          {folder.name}
        </FolderLink>
      ))}
      <FolderLink to="/mail/drafts" icon={PencilLine} count={counts.drafts}>
        Drafts
      </FolderLink>
      {labels.length > 0 ? (
        <h2 className="text-fg-subtle text-caption mt-5 px-3 pb-1">Labels</h2>
      ) : null}
      {labels.map((label) => (
        <FolderLink
          key={label.id}
          to="/mail"
          search={{ label: label.id }}
          icon={Tag}
        >
          {label.name}
        </FolderLink>
      ))}
    </nav>
  );
}
