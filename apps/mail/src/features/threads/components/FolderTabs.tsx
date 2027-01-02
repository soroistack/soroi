import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { showTab } from "~/features/shell/look";
import { focusPage, handlerOf } from "~/features/shortcuts/bindings";
import { useKeys } from "~/features/shortcuts/use-keys";
import { FOLDERS, folderSearch } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

const look = (active: boolean) =>
  cn(
    "rounded-control flex h-9 shrink-0 items-center gap-2 px-3 text-sm transition-colors",
    active
      ? "bg-raised text-fg font-medium"
      : "text-fg-muted hover:bg-raised/60 hover:text-fg",
  );

export function FolderTabs() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const box = useBox();
  const params = { box: boxName(box) };
  const { data: counts } = useSuspenseQuery(
    trpc.threads.counts.queryOptions({ box }),
  );
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  const { folder = "inbox", label, q } = useSearch({ from: "/_app/mail/$box" });
  const inDrafts = useLocation().pathname.endsWith("/drafts");
  const tabs = [
    ...FOLDERS.map(({ id, name }) => ({
      id,
      name,
      count: id === "inbox" ? counts.unread : 0,
      link: { to: "/mail/$box", params, search: folderSearch(id) } as const,
    })),
    {
      id: "drafts",
      name: "Drafts",
      count: counts.drafts,
      link: { to: "/mail/$box/drafts", params } as const,
    },
  ];
  const open = inDrafts ? "drafts" : label || q ? null : folder;
  const go = (step: 1 | -1) => {
    const at = tabs.findIndex((tab) => tab.id === open);
    const next = tabs[at < 0 ? 0 : at + step];
    if (next) void navigate(next.link);
  };
  useKeys({ nextTab: () => go(1), previousTab: () => go(-1) });
  return (
    <nav
      aria-label="Folders"
      className="relative flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          {...tab.link}
          onClick={focusPage}
          ref={tab.id === open ? showTab : undefined}
          className={look(tab.id === open)}
        >
          {tab.name}
          {tab.count > 0 ? (
            <span
              className={cn(
                "text-2xs font-mono",
                tab.id === "inbox" ? "text-accent" : "text-fg-subtle",
              )}
            >
              {tab.count}
            </span>
          ) : null}
        </Link>
      ))}
      {labels.length > 0 ? (
        <button
          type="button"
          ref={label ? showTab : undefined}
          onClick={() => handlerOf("labels")?.()}
          className={cn(look(Boolean(label)), "cursor-pointer lg:hidden")}
        >
          <Tag className="size-3.5" />
          <span className="max-w-40 truncate">{label ?? "Labels"}</span>
        </button>
      ) : null}
      {q ? <span className={look(true)}>Found for "{q}"</span> : null}
    </nav>
  );
}
