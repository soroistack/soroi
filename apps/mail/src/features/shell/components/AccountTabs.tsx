import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useTRPC } from "~/platform/trpc-client";

const showTab = (tab: HTMLElement | null) =>
  tab?.scrollIntoView({ block: "nearest", inline: "nearest" });

export function AccountTabs() {
  const trpc = useTRPC();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const open = Number(useParams({ strict: false }).box);
  return (
    <div className="relative flex min-w-0 [scrollbar-width:none] gap-1 overflow-x-auto py-1.5 md:max-w-80 lg:max-w-lg xl:max-w-2xl">
      {boxes.map((item) => (
        <Link
          key={item.box}
          ref={item.box === open ? showTab : undefined}
          to="/mail/$box"
          params={{ box: String(item.box) }}
          search={{}}
          aria-current={item.box === open ? "page" : undefined}
          className={cn(
            "rounded-control flex h-8 min-w-0 shrink-0 items-center gap-2 px-3 text-sm transition-colors",
            item.box === open
              ? "bg-raised text-fg"
              : "text-fg-muted hover:bg-raised/60 hover:text-fg",
          )}
        >
          {boxes.length > 1 ? <KeyHint keys={String(item.box)} /> : null}
          <span className="max-w-56 truncate">{item.address}</span>
          {item.unread > 0 ? (
            <span className="text-accent text-2xs font-mono font-medium">
              {item.unread}
              <span className="sr-only"> unread</span>
            </span>
          ) : null}
        </Link>
      ))}
    </div>
  );
}
