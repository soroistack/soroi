import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import { PayersField } from "~/features/entries/components/PayersField";
import { SplitField } from "~/features/entries/components/SplitField";
import { BillSheet } from "~/features/landing/components/BillSheet";

const field =
  "font-display hover:bg-raised/60 focus-visible:bg-raised/60 rounded-control h-12 min-w-0 bg-transparent px-2 text-xl font-medium tracking-tight transition-colors duration-150 focus-visible:outline-none sm:text-2xl lg:text-xl xl:text-2xl";

export function HeroBill({
  form,
  onTouch,
}: {
  form: ExpenseForm;
  onTouch: () => void;
}) {
  return (
    <div
      id="hub"
      data-sheet="hub"
      onPointerDownCapture={onTouch}
      onFocusCapture={onTouch}
      className="split-hub"
    >
      <BillSheet className="flex flex-col gap-5 px-4 pt-5 pb-9 sm:px-8 sm:pt-7 sm:pb-11">
        <div className="-mx-2 flex flex-wrap items-center">
          <input
            value={form.title}
            onChange={(event) => form.setTitle(event.target.value)}
            placeholder="What for"
            aria-label="What for"
            maxLength={200}
            className={`${field} placeholder:text-fg-subtle grow basis-72`}
          />
          <label className="text-fg-subtle font-display ml-auto flex items-center pl-2 text-xl font-medium sm:text-2xl lg:text-xl xl:text-2xl">
            €
            <input
              inputMode="decimal"
              value={form.amount}
              onChange={(event) => form.setAmount(event.target.value)}
              placeholder="0.00"
              aria-label="Amount in euros"
              className={`${field} text-fg placeholder:text-fg-subtle split-amount text-right tabular-nums`}
            />
          </label>
        </div>
        <PayersField form={form} />
        <div data-shares className="split-shares">
          <SplitField form={form} />
        </div>
      </BillSheet>
    </div>
  );
}
