import type { CallView } from "~/features/calls/server/views";
import { Avatar, buttonVariants, cn } from "@soroi/ui";
import { Video } from "lucide-react";
import { callStatus } from "~/features/calls/call-text";
import { useMembers } from "~/features/members/components/use-members";

// The message of a call: who is in it and a Join button, and its length afterwards.
export function CallCard({ call }: { call: CallView }) {
  const { memberOf, nameOf } = useMembers();
  const people = call.people.map((person) => ({
    member: person.userId ? memberOf(person.userId) : null,
    // Someone with an account can also come by the link alone.
    name:
      person.userId && memberOf(person.userId)
        ? nameOf(person.userId)
        : `${person.name} (guest)`,
  }));
  return (
    <div className="bg-raised/70 rounded-panel mt-1 flex w-full max-w-md items-center gap-3 p-3">
      <span
        className={cn(
          "rounded-control grid size-10 shrink-0 place-items-center",
          call.endedAt
            ? "bg-surface text-fg-subtle"
            : "bg-accent text-accent-ink",
        )}
      >
        <Video className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-sm font-semibold">{call.title || "Call"}</p>
        <div className="flex min-w-0 items-center gap-2">
          {people.length ? (
            <span className="flex shrink-0 gap-1">
              {people.slice(0, 4).map((person, index) => (
                <Avatar
                  key={index}
                  name={person.name}
                  email={person.member?.email ?? null}
                  color={person.member?.color}
                  className="size-5"
                />
              ))}
            </span>
          ) : null}
          <p className="text-fg-muted text-caption truncate">
            {callStatus(
              call,
              people.map((person) => person.name),
            )}
          </p>
        </div>
      </div>
      {call.link ? (
        <a
          href={call.link}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "primary", size: "sm" })}
        >
          Join
        </a>
      ) : null}
    </div>
  );
}
