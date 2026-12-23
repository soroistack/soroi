import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import { cn, inputClasses } from "@soroi/ui";
import { formatMoney } from "~/features/money/amount";

export function PayersField({ form }: { form: ExpenseForm }) {
  const { group } = form;
  const left = (form.total ?? 0) - form.paidSum;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Paid by</span>
        <button
          type="button"
          onClick={() => form.setSeveral(!form.several)}
          className="text-accent text-caption cursor-pointer hover:underline"
        >
          {form.several ? "One person paid" : "Several people paid"}
        </button>
      </div>
      {form.several ? (
        <ul className="flex flex-col gap-1.5">
          {group.people.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-sm">
                {item.isYou ? `${item.name} (you)` : item.name}
              </span>
              <input
                inputMode="decimal"
                value={form.paid[item.id] ?? ""}
                onChange={(event) =>
                  form.setPaid({ ...form.paid, [item.id]: event.target.value })
                }
                placeholder="0.00"
                aria-label={`${item.name} paid`}
                className={cn(inputClasses, "h-9 w-28 text-right tabular-nums")}
              />
            </li>
          ))}
          {form.total ? (
            <li
              className={cn(
                "text-caption text-right",
                left === 0 ? "text-fg-subtle" : "text-del",
              )}
            >
              {left === 0
                ? "Adds up."
                : left > 0
                  ? `${formatMoney(left, group.currency)} not paid by anyone yet`
                  : `${formatMoney(-left, group.currency)} more than the total`}
            </li>
          ) : null}
        </ul>
      ) : (
        <select
          value={form.payer}
          onChange={(event) => form.setPayer(event.target.value)}
          aria-label="Paid by"
          className={cn(inputClasses, "h-10")}
        >
          {group.people.map((item) => (
            <option key={item.id} value={item.id}>
              {item.isYou ? `${item.name} (you)` : item.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
