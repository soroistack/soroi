import { formatCents } from "~/features/billing/format-money";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";
import { GlassPanel } from "~/ui/GlassPanel";

const ROWS = [
  {
    label: "Small server",
    detail: "2 vCPU, 4 GB memory, with backups",
    cents: EXAMPLE_PRICES.smallServerCents,
  },
  {
    label: "Small Postgres database",
    detail: "Its own server and 20 GB of storage",
    cents: EXAMPLE_PRICES.smallDatabaseCents,
  },
  {
    label: "Extra disk",
    detail: "20 GB, attached to a server",
    cents: EXAMPLE_PRICES.extraDisk20GbCents,
  },
  { label: "Domain DNS and HTTPS", detail: "For every app", cents: 0 },
] as const;

export function PricingSection() {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="grid scroll-mt-8 grid-cols-[minmax(0,1fr)] items-start gap-10 py-20 sm:py-28 lg:grid-cols-2 lg:gap-16"
    >
      <SectionIntro id="pricing-heading" title="Honest pricing">
        <p>
          You pay the Hetzner price plus a small markup. Orbit shows the price
          of every resource before you click, and one total before you approve.
        </p>
        <p>
          Billing runs by the hour and never goes above the monthly price. VAT
          is separate. There is no plan to pick and no fee per app.
        </p>
      </SectionIntro>
      <Reveal>
        <GlassPanel className="flex flex-col p-2">
          <table className="w-full text-left">
            <caption className="text-fg-subtle px-3 pt-2 pb-3 text-left text-xs">
              Example prices in Germany, per month, excluding VAT
            </caption>
            <tbody className="divide-line divide-y">
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="px-3 py-3.5 font-normal">
                    <span className="text-fg block font-medium">
                      {row.label}
                    </span>
                    <span className="text-fg-muted block text-sm">
                      {row.detail}
                    </span>
                  </th>
                  <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                    {row.cents > 0 ? (
                      <span className="text-fg">{formatCents(row.cents)}</span>
                    ) : (
                      <span className="text-fg-subtle">Included</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      </Reveal>
    </section>
  );
}
