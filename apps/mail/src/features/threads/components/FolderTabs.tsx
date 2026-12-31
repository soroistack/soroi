import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { useBox } from "~/features/mailbox/components/use-box";
import { showTab } from "~/features/shell/look";
import { handlerOf } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { FOLDERS, folderSearch } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

const MAX_LABELS = 5;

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
  const shown = labels.filter(
    (item, index) => index < MAX_LABELS || item.id === label,
  );
  return (
    <nav
      aria-label="Folders"
      className="relative flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto"
    >
      {FOLDERS.map((item) => (
        <Link
          key={item.id}
          to="/mail/$box"
          params={params}
          search={folderSearch(item.id)}
          ref={inFolder && folder === item.id ? showTab : undefined}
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
      {shown.map((item) => (
        <Link
          key={item.id}
          to="/mail/$box"
          params={params}
          search={{ label: item.id }}
          ref={item.id === label ? showTab : undefined}
          className={look(item.id === label)}
        >
          <Tag className="size-3.5" />
          <span className="max-w-40 truncate">{item.name}</span>
        </Link>
      ))}
      {labels.length > MAX_LABELS ? (
        <button
          type="button"
          onClick={() => handlerOf("labels")?.()}
          className={cn(look(false), "cursor-pointer")}
        >
          All labels
          <KeyHint id="labels" />
        </button>
      ) : null}
      {q ? <span className={look(true)}>Found for "{q}"</span> : null}
    </nav>
  );
}
