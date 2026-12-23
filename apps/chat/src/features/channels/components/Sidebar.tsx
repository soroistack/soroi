import { useState } from "react";
import { Avatar, cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { AtSign, Hash, List, Plus, Smile } from "lucide-react";
import { NewChannelDialog } from "~/features/channels/components/NewChannelDialog";
import { NewDirectDialog } from "~/features/channels/components/NewDirectDialog";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { useMembers } from "~/features/members/components/use-members";
import { SpaceSwitch } from "~/features/personal/components/SpaceSwitch";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

const rowClass =
  "rounded-control flex h-8 items-center gap-2 px-2.5 text-sm transition-colors";

function rowState(active: boolean, unread: boolean) {
  return cn(
    rowClass,
    active
      ? "bg-raised text-fg"
      : unread
        ? "text-fg hover:bg-raised/60 font-semibold"
        : "text-fg-muted hover:bg-raised/60 hover:text-fg",
  );
}

export function Sidebar() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.channels.sidebar.queryOptions());
  const { memberOf, nameOf } = useMembers();
  const session = useSession();
  const params = useParams({ strict: false });
  const [dialog, setDialog] = useState<"channel" | "direct" | null>(null);

  return (
    <nav className="flex flex-col gap-5 px-2 py-4" aria-label="Channels">
      {session.workspace ? <SpaceSwitch workspace={session.workspace} /> : null}
      <div className="flex flex-col">
        <Link
          to="/activity"
          className={rowClass}
          activeProps={{ className: "bg-raised text-fg" }}
          inactiveProps={{
            className: "text-fg-muted hover:bg-raised/60 hover:text-fg",
          }}
        >
          <AtSign className="size-4 shrink-0" />
          Activity
        </Link>
        <Link
          to="/channels"
          className={rowClass}
          activeProps={{ className: "bg-raised text-fg" }}
          inactiveProps={{
            className: "text-fg-muted hover:bg-raised/60 hover:text-fg",
          }}
        >
          <List className="size-4 shrink-0" />
          All channels
        </Link>
        <Link
          to="/emojis"
          className={rowClass}
          activeProps={{ className: "bg-raised text-fg" }}
          inactiveProps={{
            className: "text-fg-muted hover:bg-raised/60 hover:text-fg",
          }}
        >
          <Smile className="size-4 shrink-0" />
          Emojis
        </Link>
      </div>

      <section className="flex flex-col">
        <SectionTitle
          label="Channels"
          onAdd={() => setDialog("channel")}
          addLabel="New channel"
        />
        {data.channels.map((item) => (
          <Link
            key={item.id}
            to="/c/$channelId"
            params={{ channelId: item.id }}
            className={rowState(params.channelId === item.id, item.unread)}
          >
            <Hash className="text-fg-subtle size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <NoticeCount count={item.notices} />
          </Link>
        ))}
      </section>

      <section className="flex flex-col">
        <SectionTitle
          label="Direct messages"
          onAdd={() => setDialog("direct")}
          addLabel="New direct message"
        />
        {data.directs.map((item) => {
          const person = memberOf(item.people[0] ?? "");
          const self = item.people[0] === session.user.id;
          return (
            <Link
              key={item.id}
              to="/c/$channelId"
              params={{ channelId: item.id }}
              className={rowState(params.channelId === item.id, item.unread)}
            >
              <Avatar
                name={person?.name ?? null}
                email={person?.email ?? null}
                color={person?.color}
                className="size-5"
              />
              <span className="min-w-0 flex-1 truncate">
                {item.people.map(nameOf).join(", ")}
                {self ? (
                  <span className="text-fg-subtle font-normal"> (you)</span>
                ) : null}
              </span>
              <NoticeCount count={item.notices} />
            </Link>
          );
        })}
        {data.directs.length === 0 ? (
          <button
            type="button"
            onClick={() => setDialog("direct")}
            className="text-fg-subtle hover:text-fg cursor-pointer px-2.5 py-1 text-left text-sm"
          >
            Write to someone
          </button>
        ) : null}
      </section>

      {dialog === "channel" ? (
        <NewChannelDialog onClose={() => setDialog(null)} />
      ) : null}
      {dialog === "direct" ? (
        <NewDirectDialog onClose={() => setDialog(null)} />
      ) : null}
    </nav>
  );
}

function SectionTitle({
  label,
  addLabel,
  onAdd,
}: {
  label: string;
  addLabel: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex h-8 items-center justify-between pr-1 pl-2.5">
      <h2 className="text-fg-subtle text-caption font-medium">{label}</h2>
      <button
        type="button"
        onClick={onAdd}
        aria-label={addLabel}
        title={addLabel}
        className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-6 cursor-pointer place-items-center"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
