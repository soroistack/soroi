import type { ReactNode } from "react";
import type { Member } from "~/features/members/server/members";
import type { Answer } from "~/features/personal/server/requests";
import { Avatar, Button, ConfirmButton } from "@soroi/ui";

// Someone who wants to chat, or an invite to a group, with the three answers.
export function AnswerRow({
  from,
  children,
  busy,
  onAnswer,
}: {
  from: Member;
  children: ReactNode;
  busy: boolean;
  onAnswer: (answer: Answer) => void;
}) {
  return (
    <li className="bg-raised/60 rounded-control flex items-start gap-3 p-2.5">
      <Avatar
        name={from.name}
        email={null}
        color={from.color}
        className="size-12 text-base"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
        <div>{children}</div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => onAnswer("accept")}
          >
            Accept
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onAnswer("decline")}
          >
            Decline
          </Button>
          <ConfirmButton
            size="sm"
            variant="ghost"
            disabled={busy}
            confirmLabel={`Block ${from.name}`}
            onConfirm={() => onAnswer("block")}
          >
            Block
          </ConfirmButton>
        </div>
      </div>
    </li>
  );
}
