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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <Avatar
        name={from.name}
        email={null}
        color={from.color}
        className="size-9"
      />
      <div className="min-w-48 flex-1 text-sm">{children}</div>
      <div className="flex gap-1.5">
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
    </li>
  );
}
