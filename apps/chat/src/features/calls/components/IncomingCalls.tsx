import { useState } from "react";
import { Avatar, Button, buttonVariants } from "@soroi/ui";
import { useOpenCalls } from "~/features/calls/components/use-open-calls";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

// A notice on every page while someone calls in a direct message. It goes away when the person
// joins or closes it, and when the call ends.
export function IncomingCalls() {
  const session = useSession();
  const { memberOf, nameOf } = useMembers();
  const [closed, setClosed] = useState<string[]>([]);
  const calls = useOpenCalls().filter(
    (call) =>
      call.direct &&
      call.startedBy !== session.user.id &&
      !call.joined &&
      !closed.includes(call.messageId),
  );
  const close = (messageId: string) =>
    setClosed((list) => [...list, messageId]);
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-16 z-30 flex flex-col gap-2 sm:left-auto sm:w-96"
    >
      {calls.map((call) => {
        const caller = memberOf(call.startedBy);
        return (
          <div
            key={call.messageId}
            className="rounded-panel bg-surface shadow-menu flex items-center gap-3 p-3"
          >
            <Avatar
              name={caller?.name ?? null}
              email={caller?.email ?? null}
              color={caller?.color}
              className="size-9"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {nameOf(call.startedBy)}
              </p>
              <p className="text-fg-muted text-caption truncate">
                {call.title ? `Calls you: ${call.title}` : "Calls you"}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => close(call.messageId)}
            >
              Not now
            </Button>
            <a
              href={call.link ?? undefined}
              target="_blank"
              rel="noreferrer"
              onClick={() => close(call.messageId)}
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Join
            </a>
          </div>
        );
      })}
    </div>
  );
}
