import type { Transfer } from "~/features/money/settle";
import { Button, cn } from "@soroi/ui";
import { ArrowRight, Check, PartyPopper } from "lucide-react";
import { nameOf } from "~/features/landing/demo-trip";
import { formatMoney } from "~/features/money/amount";

const line = "flex h-10 items-center gap-1.5";

export function HeroPlan({
  plan,
  made,
  count,
  pressed,
  onRecord,
}: {
  plan: Transfer[];
  made: Transfer[];
  count: number;
  pressed: boolean;
  onRecord: (move: Transfer) => void;
}) {
  return (
    <div className="split-plan flex flex-col">
      <p className="font-display pb-1 text-sm font-medium">Settle up</p>
      <ul>
        {made.map((move) => (
          <li key={`${move.from}-${move.to}`} className={line}>
            <Check className="text-accent size-4" />
            <span>
              {nameOf(move.from)} paid {nameOf(move.to)}
            </span>
            <span className="font-medium tabular-nums">
              {formatMoney(move.amount, "EUR")}
            </span>
          </li>
        ))}
        {plan.map((move) => (
          <li key={`${move.from}-${move.to}`} className={line}>
            <span>{nameOf(move.from)}</span>
            <ArrowRight className="text-fg-subtle size-3.5" />
            <span>{nameOf(move.to)}</span>
            <span className="font-medium tabular-nums">
              {formatMoney(move.amount, "EUR")}
            </span>
            <Button
              size="sm"
              onClick={() => onRecord(move)}
              className={cn("ml-auto", pressed && "split-pressed")}
            >
              Record
            </Button>
          </li>
        ))}
      </ul>
      {plan.length === 0 ? (
        <p className={line}>
          <PartyPopper className="text-accent size-4" />
          Everyone is even on all {count} bills.
        </p>
      ) : (
        <p className="text-fg-subtle text-caption pt-1">
          The fewest payments that settle all {count} bills.
        </p>
      )}
    </div>
  );
}
