import { cn } from "@soroi/ui";
import { Outlet, useParams } from "@tanstack/react-router";
import { ThreadList } from "~/features/threads/components/ThreadList";

export function ListLayout() {
  const open = useParams({ strict: false }).threadId !== undefined;
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <aside
        className={cn(
          "bg-surface/70 w-full shrink-0 flex-col md:flex md:w-88",
          open ? "hidden" : "flex",
        )}
      >
        <ThreadList />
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
