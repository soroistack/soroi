import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { useTRPC } from "~/platform/trpc-client";

export function InboxEmpty() {
  const trpc = useTRPC();
  const { data: counts } = useSuspenseQuery(
    trpc.conversations.counts.queryOptions(),
  );
  const { data: inbox } = useSuspenseQuery(trpc.inbox.get.queryOptions());
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <Inbox className="text-fg-subtle size-8" />
      {counts.open > 0 ? (
        <p className="text-fg-muted text-sm">
          Pick a conversation. {counts.waiting} of {counts.open} open wait for
          an answer.
        </p>
      ) : (
        <>
          <p className="text-fg text-sm font-medium">No questions yet</p>
          <p className="text-fg-muted max-w-sm text-sm">
            Put the chat widget on your site, or send e-mail to{" "}
            <span className="text-fg font-mono">{inbox.address}</span>.
          </p>
          <Link
            to="/settings"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            Get the widget
          </Link>
        </>
      )}
    </div>
  );
}
