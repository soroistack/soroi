import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

// The inbox of a customer. The e-mail from the shop comes in on top and is open.
export function HeroInbox({
  id,
  address,
  older,
  arrived,
  children,
}: {
  id: string;
  address: string;
  older: [from: string, subject: string][];
  arrived: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-to={id}
      className="rounded-panel bg-surface shadow-menu send-inbox overflow-hidden"
    >
      <p className="text-fg-muted flex h-14 items-center gap-3 px-5 text-sm">
        <Inbox className="size-4 shrink-0" />
        <span className="truncate">{address}</span>
      </p>
      <div data-here={arrived || undefined} className="send-arrival">
        <div className="min-h-0 overflow-hidden px-3">{children}</div>
      </div>
      <ul className="px-5 pt-1 text-sm">
        {older.map(([from, subject]) => (
          <li key={from} className="py-2">
            <p className="truncate font-medium">{from}</p>
            <p className="text-fg-muted truncate">{subject}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
