import type { DatabasePlan } from "~/features/database-hosting/database-plans";
import { formatCents } from "~/features/billing/format-money";
import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";
import { findLocation } from "~/features/locations/locations";

export function PlanTable({
  plans,
  location,
}: {
  plans: DatabasePlan[];
  location: string | null;
}) {
  const text = databaseHostingText.plans;
  const city = location ? findLocation(location)?.city : null;
  const priced = city && plans.every((plan) => plan.monthlyCents !== null);
  return (
    <div className="flex flex-col gap-5">
      <table className="w-full text-left">
        <thead className="text-fg-subtle text-sm">
          <tr>
            <th scope="col" className="pb-3 font-normal">
              {text.columns.size}
            </th>
            <th scope="col" className="hidden pb-3 font-normal sm:table-cell">
              {text.columns.cpu}
            </th>
            <th scope="col" className="hidden pb-3 font-normal sm:table-cell">
              {text.columns.memory}
            </th>
            <th scope="col" className="hidden pb-3 font-normal sm:table-cell">
              {text.columns.disk}
            </th>
            <th scope="col" className="pb-3 text-right font-normal">
              {text.columns.price}
            </th>
          </tr>
        </thead>
        <tbody className="divide-line border-line divide-y border-y">
          {plans.map((plan) => (
            <tr key={plan.name}>
              <th scope="row" className="py-4 pr-4 font-medium">
                {text.sizes[plan.name]}
                <span className="text-fg-muted block font-normal sm:hidden">
                  {text.specs(plan.cores, plan.memoryGb, plan.diskGb)}
                </span>
              </th>
              <td className="text-fg-muted hidden py-4 pr-4 sm:table-cell">
                {text.cpu(plan.cores)}
              </td>
              <td className="text-fg-muted hidden py-4 pr-4 sm:table-cell">
                {text.gigabytes(plan.memoryGb)}
              </td>
              <td className="text-fg-muted hidden py-4 pr-4 sm:table-cell">
                {text.gigabytes(plan.diskGb)}
              </td>
              <td className="py-4 text-right font-mono text-lg tabular-nums">
                {plan.monthlyCents === null ? (
                  <span className="text-fg-subtle font-sans text-base">
                    {text.noPrice}
                  </span>
                ) : (
                  formatCents(plan.monthlyCents)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-fg-muted max-w-2xl">
        {priced ? text.priced(city) : text.unpriced} {text.grow}
      </p>
    </div>
  );
}
