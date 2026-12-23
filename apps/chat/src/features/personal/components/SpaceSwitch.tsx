import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { useSpace } from "~/features/personal/components/space-context";
import { useTRPC } from "~/platform/trpc-client";

const tabClass =
  "rounded-chip flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 text-sm font-medium transition-colors";
const state = (active: boolean) =>
  active ? "bg-surface text-fg" : "text-fg-muted hover:text-fg";

// Work on the left, private on the right. From the workspace, personal chats show as a number only.
export function SpaceSwitch({
  workspace,
  className,
}: {
  workspace: { name: string };
  className?: string;
}) {
  const trpc = useTRPC();
  const space = useSpace();
  const { data } = useSuspenseQuery(trpc.personal.waiting.queryOptions());
  return (
    <nav
      aria-label="Workspace or personal"
      className={cn("bg-raised/70 rounded-control flex gap-1 p-1", className)}
    >
      <Link to="/" className={cn(tabClass, state(space === "workspace"))}>
        <span className="truncate">{workspace.name}</span>
      </Link>
      <Link
        to="/personal"
        className={cn(tabClass, state(space === "personal"))}
      >
        Personal
        {space === "workspace" ? <NoticeCount count={data.total} /> : null}
      </Link>
    </nav>
  );
}
