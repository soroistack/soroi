import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { CURRENCIES, formatMoney, parseMoney } from "~/features/money/money";
import { PLATFORMS, platformName } from "~/features/platforms/platform";
import { useTRPC } from "~/platform/trpc-client";

const asText = (cents: number) => (cents === 0 ? "" : String(cents / 100));

export function BudgetForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.budget.get.queryOptions());
  const [currency, setCurrency] = useState(data.currency);
  const [amounts, setAmounts] = useState({
    google: asText(data.google),
    meta: asText(data.meta),
  });
  const cents = {
    google: amounts.google.trim() === "" ? 0 : parseMoney(amounts.google),
    meta: amounts.meta.trim() === "" ? 0 : parseMoney(amounts.meta),
  };
  const valid = cents.google !== null && cents.meta !== null;
  const save = useMutation(
    trpc.budget.save.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success("Budget saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Month budget</h2>
        <p className="text-fg-muted text-sm">
          What each platform may cost in a month. Soroi warns when the forecast
          goes over it; the platforms do not stop at it.
        </p>
      </div>
      <form
        className="rounded-panel bg-surface flex flex-col gap-5 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          save.mutate({
            currency: currency as (typeof CURRENCIES)[number],
            google: cents.google ?? 0,
            meta: cents.meta ?? 0,
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {PLATFORMS.map((platform) => (
            <label key={platform} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">
                {platformName[platform]}
              </span>
              <input
                inputMode="decimal"
                placeholder="No budget"
                value={amounts[platform]}
                onChange={(event) =>
                  setAmounts((value) => ({
                    ...value,
                    [platform]: event.target.value,
                  }))
                }
                aria-invalid={cents[platform] === null}
                className={cn(inputClasses, "h-10 tabular-nums")}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Currency</span>
            <select
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className={cn(inputClasses, "h-10")}
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-fg-muted text-sm">
            Together{" "}
            <span className="text-fg tabular-nums">
              {formatMoney((cents.google ?? 0) + (cents.meta ?? 0), currency)}
            </span>{" "}
            a month
          </p>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || save.isPending}
          >
            Save budget
          </Button>
        </div>
      </form>
    </section>
  );
}
