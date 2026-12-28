import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import type { SplitMode } from "~/features/money/split";
import { cn, inputClasses } from "@soroi/ui";
import { Check } from "lucide-react";
import { formatMoney } from "~/features/money/amount";
import { SPLIT_MODES } from "~/features/money/split";

const LABELS: Record<SplitMode, string> = {
  equal: "Equally",
  exact: "Amounts",
  percent: "Percent",
  shares: "Shares",
};

export function SplitField({ form }: { form: ExpenseForm }) {
  const { group, mode } = form;
  const money = (minor: number) => formatMoney(minor, group.currency);

  let status: { text: string; bad: boolean } | null = null;
  if (mode === "exact" && form.total) {
    const left = form.total - form.partSum;
    status =
      left === 0
        ? { text: "Adds up.", bad: false }
        : left > 0
          ? { text: `${money(left)} left to give out`, bad: true }
          : { text: `${money(-left)} more than the total`, bad: true };
  } else if (mode === "percent") {
    const left = Math.round((100 - form.partSum) * 10_000) / 10_000;
    status =
      left === 0
        ? { text: "Adds up to 100%.", bad: false }
        : {
            text: `${Math.abs(left)}% ${left > 0 ? "left" : "too much"}`,
            bad: true,
          };
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">Split</span>
        <div
          role="radiogroup"
          aria-label="How to split"
          className="border-line-strong rounded-control flex border p-0.5"
        >
          {SPLIT_MODES.map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={mode === item}
              onClick={() => form.changeMode(item)}
              className={cn(
                "rounded-chip text-caption h-7 cursor-pointer px-2 transition-colors sm:px-2.5",
                mode === item
                  ? "bg-accent text-accent-ink"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {LABELS[item]}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {group.people.map((item) => {
          // Typed amounts show even before they add up to the total.
          const owed =
            mode === "exact"
              ? form.parts.find((row) => row.personId === item.id)?.value
              : form.owedOf.get(item.id);
          const label = item.isYou ? `${item.name} (you)` : item.name;
          return (
            <li key={item.id} className="flex h-9 items-center gap-3">
              {mode === "equal" ? (
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={form.included.has(item.id)}
                    onChange={(event) => {
                      const next = new Set(form.included);
                      if (event.target.checked) next.add(item.id);
                      else next.delete(item.id);
                      form.setIncluded(next);
                    }}
                  />
                  <span className="border-line-strong peer-checked:bg-accent peer-checked:border-accent text-accent-ink peer-focus-visible:shadow-focus grid size-5 shrink-0 place-items-center rounded-md border">
                    {form.included.has(item.id) ? (
                      <Check className="size-3.5" />
                    ) : null}
                  </span>
                  <span className="truncate">{label}</span>
                </label>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {label}
                  </span>
                  <span className="relative">
                    <input
                      inputMode="decimal"
                      value={form.values[item.id] ?? ""}
                      onChange={(event) =>
                        form.setValues({
                          ...form.values,
                          [item.id]: event.target.value,
                        })
                      }
                      placeholder="0"
                      aria-label={`${LABELS[mode]} for ${item.name}`}
                      className={cn(
                        inputClasses,
                        "h-9 w-24 text-right tabular-nums",
                        mode === "percent" && "pr-7",
                      )}
                    />
                    {mode === "percent" ? (
                      <span className="text-fg-subtle text-caption pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">
                        %
                      </span>
                    ) : null}
                  </span>
                </>
              )}
              <span className="text-fg-subtle text-caption w-20 shrink-0 text-right tabular-nums">
                {owed !== undefined ? money(owed) : ""}
              </span>
            </li>
          );
        })}
      </ul>
      {status ? (
        <p
          className={cn(
            "text-caption text-right",
            status.bad ? "text-del" : "text-fg-subtle",
          )}
        >
          {status.text}
        </p>
      ) : null}
    </div>
  );
}
