import { Inbox } from "lucide-react";
import { Receipt } from "~/features/landing/components/Receipt";
import { grete } from "~/features/landing/demo-mails";

const older = [
  ["Nõmme Spordikeskus", "Swimming starts at 18.30 from January"],
  ["Mari Tamm", "Photos from Saturday"],
  ["Tartu Maja", "Meter readings for December"],
  ["Rahva Raamat", "Your book is in the Viru shop"],
  ["Helena", "Can you take the dog on Friday?"],
];

// The inbox of the customer. The receipt comes in on top and is open.
export function HeroInbox({ arrived }: { arrived: boolean }) {
  return (
    <div
      data-to="grete"
      className="rounded-panel bg-surface shadow-menu send-inbox overflow-hidden"
    >
      <p className="text-fg-muted flex h-14 items-center gap-3 px-5 text-sm">
        <Inbox className="size-4 shrink-0" />
        <span className="truncate">{grete.to[0]}</span>
      </p>
      <div data-here={arrived || undefined} className="send-arrival">
        <div className="min-h-0 overflow-hidden px-3">
          <Receipt />
        </div>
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
