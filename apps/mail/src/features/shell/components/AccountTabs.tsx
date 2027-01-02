import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { boxName } from "~/features/mailbox/box-name";
import { showTab } from "~/features/shell/look";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useTRPC } from "~/platform/trpc-client";

export function AccountTabs() {
  const trpc = useTRPC();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const tabs = addressTabs(boxes);
  const open = useParams({ strict: false }).box;
  return (
    <div className="relative flex min-w-0 [scrollbar-width:none] gap-1 overflow-x-auto py-1.5 md:max-w-64 lg:max-w-80 xl:max-w-xl 2xl:max-w-3xl">
      {tabs.map((item) => (
        <Link
          key={item.box}
          ref={boxName(item.box) === open ? showTab : undefined}
          to="/mail/$box"
          params={{ box: boxName(item.box) }}
          search={{}}
          onClick={focusPage}
          aria-current={boxName(item.box) === open ? "page" : undefined}
          className={cn(
            "rounded-control flex h-8 min-w-0 shrink-0 items-center gap-2 px-3 text-sm transition-colors",
            boxName(item.box) === open
              ? "bg-raised text-fg"
              : "text-fg-muted hover:bg-raised/60 hover:text-fg",
          )}
        >
          {tabs.length > 1 ? <KeyHint id={item.key} /> : null}
          <span className="max-w-56 truncate">{item.name}</span>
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
