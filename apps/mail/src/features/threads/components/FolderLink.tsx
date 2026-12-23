import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { MailSearch } from "~/features/threads/mail-search";
import { cn } from "@soroi/ui";
import { Link, useLocation, useSearch } from "@tanstack/react-router";

export function FolderLink({
  to,
  search = {},
  icon: Icon,
  count = 0,
  children,
}: {
  to: "/mail" | "/mail/drafts";
  search?: MailSearch;
  icon: LucideIcon;
  count?: number;
  children: ReactNode;
}) {
  const current = useSearch({ from: "/_app/mail" });
  const inDrafts = useLocation().pathname.startsWith("/mail/drafts");
  const active =
    to === "/mail/drafts"
      ? inDrafts
      : !inDrafts &&
        !current.q &&
        current.label === search.label &&
        (current.label !== undefined || current.folder === search.folder);
  return (
    <Link
      to={to}
      search={search}
      className={cn(
        "rounded-control flex items-center gap-3 px-3 py-2 text-sm transition-colors",
        active
          ? "bg-raised text-fg font-medium"
          : "text-fg-muted hover:bg-raised/60 hover:text-fg",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count > 0 ? (
        <span className="text-fg-muted text-2xs font-mono">{count}</span>
      ) : null}
    </Link>
  );
}
