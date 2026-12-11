import { cn } from "@soroi/ui";
import { Outlet, useParams } from "@tanstack/react-router";
import { ConversationList } from "~/features/conversations/components/ConversationList";

export function InboxLayout() {
  const params = useParams({ strict: false });
  const open = params.number !== undefined;
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <aside
        className={cn(
          "bg-surface/70 w-full shrink-0 flex-col md:flex md:w-96",
          open ? "hidden" : "flex",
        )}
      >
        <ConversationList />
      </aside>
      <section
        className={cn(
          "min-w-0 flex-1 flex-col",
          open ? "flex" : "hidden md:flex",
        )}
      >
        <Outlet />
      </section>
    </div>
  );
}
