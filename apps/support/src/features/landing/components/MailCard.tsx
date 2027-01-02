import type { ReactNode } from "react";
import { INBOX_NAME } from "~/features/landing/demo-inbox";

// The e-mail that the customer gets, as features/email/server/outgoing.ts writes it.
export function MailCard({
  subject,
  time,
  body,
  author,
  children,
}: {
  subject: string;
  time: string;
  body: string;
  author: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-3 p-5">
      <div className="flex flex-col">
        <p className="flex items-baseline gap-3 text-sm">
          <span className="font-semibold">{INBOX_NAME}</span>
          <span className="text-fg-subtle text-2xs ml-auto font-mono">
            {time}
          </span>
        </p>
        <p className="text-fg-muted truncate text-sm">Re: {subject}</p>
      </div>
      <p className="leading-6 break-words whitespace-pre-wrap">{body}</p>
      <p className="text-fg-subtle text-sm">
        {author}, {INBOX_NAME}
        <br />
        Reply to this e-mail to answer.
      </p>
      {children}
    </div>
  );
}
