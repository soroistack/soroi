import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AtSign, UserPlus, Users } from "lucide-react";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { ChatLinks } from "~/features/personal/components/ChatLinks";
import { NewGroupDialog } from "~/features/personal/components/NewGroupDialog";
import { SpaceSwitch } from "~/features/personal/components/SpaceSwitch";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

const rowClass =
  "rounded-control flex h-8 cursor-pointer items-center gap-2 px-2.5 text-left text-sm transition-colors";
const idleClass = "text-fg-muted hover:bg-raised/60 hover:text-fg";

export function PersonalSidebar() {
  const trpc = useTRPC();
  const { workspace } = useSession();
  const { data } = useSuspenseQuery(trpc.personal.waiting.queryOptions());
  const [grouping, setGrouping] = useState(false);
  return (
    <div className="flex flex-col gap-5 px-2 py-4">
      {workspace ? <SpaceSwitch workspace={workspace} /> : null}
      <nav className="flex flex-col" aria-label="Personal">
        <Link
          to="/personal"
          activeOptions={{ exact: true }}
          className={rowClass}
          activeProps={{ className: "bg-raised text-fg" }}
          inactiveProps={{ className: idleClass }}
        >
          <UserPlus className="size-4 shrink-0" />
          <span className="flex-1">People and requests</span>
          <NoticeCount count={data.asked} />
        </Link>
        <Link
          to="/personal/activity"
          className={rowClass}
          activeProps={{ className: "bg-raised text-fg" }}
          inactiveProps={{ className: idleClass }}
        >
          <AtSign className="size-4 shrink-0" />
          Activity
        </Link>
        <button
          type="button"
          onClick={() => setGrouping(true)}
          className={`${rowClass} ${idleClass}`}
        >
          <Users className="size-4 shrink-0" />
          New group
        </button>
      </nav>
      <nav className="flex flex-col" aria-label="Chats">
        <h2 className="text-fg-subtle text-caption flex h-8 items-center px-2.5 font-medium">
          Chats
        </h2>
        <ChatLinks />
      </nav>
      {grouping ? <NewGroupDialog onClose={() => setGrouping(false)} /> : null}
    </div>
  );
}
