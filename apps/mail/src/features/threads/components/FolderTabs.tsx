import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "@tanstack/react-router";
import { useBox } from "~/features/mailbox/components/use-box";
import { FOLDERS, folderSearch } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

const look = (active: boolean) =>
  cn(
    "rounded-control flex h-8 shrink-0 items-center gap-2 px-3 text-sm transition-colors",
    active
      ? "bg-raised text-fg font-medium"
      : "text-fg-muted hover:bg-raised/60 hover:text-fg",
  );

export function FolderTabs() {
  const trpc = useTRPC();
  const box = useBox();
  const params = { box: String(box) };
  const { data: counts } = useSuspenseQuery(
    trpc.threads.counts.queryOptions({ box }),
  );
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  const { folder = "inbox", label, q } = useSearch({ from: "/_app/mail/$box" });
  const inDrafts = useLocation().pathname.endsWith("/drafts");
  const inFolder = !inDrafts && !label && !q;
  const open = labels.find((item) => item.id === label);
  return (
    <nav
      aria-label="Folders"
      className="flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto"
    >
      {FOLDERS.map((item) => (
        <Link
          key={item.id}
          to="/mail/$box"
          params={params}
          search={folderSearch(item.id)}
          className={look(inFolder && folder === item.id)}
        >
          {item.name}
          {item.id === "inbox" && counts.unread > 0 ? (
            <span className="text-accent text-2xs font-mono">
              {counts.unread}
            </span>
          ) : null}
        </Link>
      ))}
      <Link to="/mail/$box/drafts" params={params} className={look(inDrafts)}>
        Drafts
        {counts.drafts > 0 ? (
          <span className="text-fg-subtle text-2xs font-mono">
            {counts.drafts}
          </span>
        ) : null}
      </Link>
      {open ? <span className={look(true)}>{open.name}</span> : null}
      {q ? <span className={look(true)}>Found for "{q}"</span> : null}
    </nav>
  );
}
