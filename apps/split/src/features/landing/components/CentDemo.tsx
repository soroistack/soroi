import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Minus, Plus } from "lucide-react";
import { formatMoney, parseAmount } from "~/features/money/amount";
import { divide } from "~/features/money/split";

const NAMES = ["Liis", "Jaan", "Mari", "Toomas", "Kertu", "Rasmus"];

export function CentDemo() {
  const [text, setText] = useState("10.00");
  const [count, setCount] = useState(3);
  const total = parseAmount(text, "EUR");
  const shares = divide(
    total ?? 0,
    Array.from({ length: count }, () => 1),
  );
  const least = Math.min(...shares);
  const extra = shares.filter((share) => share > least).length;
  return (
    <div className="bg-raised/60 rounded-panel split-cent-demo flex flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Amount <span className="text-fg-subtle font-normal">EUR</span>
          </span>
          <input
            inputMode="decimal"
            maxLength={40}
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={text !== "" && !total}
            className={cn(
              inputClasses,
              "bg-surface h-11 w-44 text-right text-base tabular-nums",
            )}
          />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">People</span>
          <div className="flex items-center gap-1">
            <Button
              aria-label="One person less"
              disabled={count === 2}
              onClick={() => setCount(count - 1)}
              className="bg-surface size-11 px-0"
            >
              <Minus />
            </Button>
            <span
              aria-live="polite"
              className="w-10 text-center text-base font-medium tabular-nums"
            >
              {count}
            </span>
            <Button
              aria-label="One person more"
              disabled={count === NAMES.length}
              onClick={() => setCount(count + 1)}
              className="bg-surface size-11 px-0"
            >
              <Plus />
            </Button>
          </div>
        </div>
      </div>
      <ul className="split-cents">
        {shares.map((share, i) => (
          <li
            key={NAMES[i]}
            data-extra={share > least || undefined}
            className="split-cent rounded-control flex flex-col gap-0.5 px-4 py-3"
          >
            <span className="text-fg-muted text-sm">{NAMES[i]}</span>
            <span className="font-display truncate text-lg font-medium tracking-tight tabular-nums sm:text-xl">
              {formatMoney(share, "EUR")}
            </span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="text-fg-muted">
        {total === null
          ? "Type an amount to split."
          : extra === 0
            ? `Even to the cent. Together ${formatMoney(total, "EUR")}.`
            : `${extra === 1 ? "One person pays" : `${extra} people pay`} a cent more. Together ${formatMoney(total, "EUR")}.`}
      </p>
    </div>
  );
}
