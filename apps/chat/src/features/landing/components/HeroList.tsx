import type { Member } from "~/features/members/server/members";
import { Avatar, cn } from "@soroi/ui";
import { Hash } from "lucide-react";
import { rowState } from "~/features/channels/components/channel-row";

export type HeroRow = {
  name: string;
  person?: Member;
  open?: boolean;
  unread?: boolean;
};

export function HeroList({
  channels,
  directs,
}: {
  channels: HeroRow[];
  directs: HeroRow[];
}) {
  return (
    <div className="chat-hero-list bg-raised/30 flex-col gap-4 px-2 py-3">
      {[
        { label: "Channels", rows: channels },
        { label: "Direct messages", rows: directs },
      ].map(({ label, rows }) => (
        <div key={label} className="flex flex-col">
          <p className="text-fg-subtle text-caption flex h-8 items-center pl-2.5 font-medium">
            {label}
          </p>
          {rows.map(({ name, person, open = false, unread = false }) => (
            <p key={name} className={cn(rowState(open, unread))}>
              {person ? (
                <Avatar
                  name={person.name}
                  email={person.email}
                  color={person.color}
                  className="size-5"
                />
              ) : (
                <Hash className="text-fg-subtle size-4 shrink-0" />
              )}
              <span className="min-w-0 truncate">{name}</span>
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
