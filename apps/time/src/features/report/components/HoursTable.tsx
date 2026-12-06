import { decimalHours, formatHours } from "~/features/clock/duration";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";
import { formatMoney } from "~/features/projects/money";

const money = (cents: number | null | undefined, currency?: string | null) =>
  cents === null || cents === undefined || !currency
    ? ""
    : formatMoney(cents, currency);

// With billed on, the first number is the worked time and the second the billed hours of the files.
// With totals, the table also shows each row's rate and amount, and one total per currency.
export function HoursTable({
  heading,
  rows,
  totalMs,
  totalBilledMs,
  billed,
  totals,
}: {
  heading: string;
  rows: {
    key: string;
    name: string;
    projectId?: string | null;
    ms: number;
    billedMs: number;
    hourlyRate?: number | null;
    amount?: number | null;
    currency?: string | null;
  }[];
  totalMs: number;
  totalBilledMs: number;
  billed: boolean;
  totals?: { currency: string; amount: number }[];
}) {
  const { projectOf } = useProjects();
  const priced = Boolean(totals?.length);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-line text-fg-subtle text-caption border-b text-left">
          <th className="px-4 py-2.5 font-medium">{heading}</th>
          <th className="px-4 py-2.5 text-right font-medium">
            {billed ? "Worked" : "h:mm"}
          </th>
          <th className="px-4 py-2.5 text-right font-medium">
            {billed ? "Billed" : "Hours"}
          </th>
          {priced ? (
            <>
              <th className="px-4 py-2.5 text-right font-medium">Rate</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount</th>
            </>
          ) : null}
        </tr>
      </thead>
      <tbody className="divide-line divide-y">
        {rows.map((row) => (
          <tr key={row.key}>
            <td className="px-4 py-2.5">
              <span className="flex items-center gap-2">
                {row.projectId !== undefined ? (
                  <ProjectDot color={projectOf(row.projectId)?.color} />
                ) : null}
                {row.name}
              </span>
            </td>
            <td className="text-fg-muted px-4 py-2.5 text-right font-mono tabular-nums">
              {formatHours(row.ms)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {decimalHours(billed ? row.billedMs : row.ms)}
            </td>
            {priced ? (
              <>
                <td className="text-fg-muted px-4 py-2.5 text-right font-mono tabular-nums">
                  {money(row.hourlyRate, row.currency)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {money(row.amount, row.currency)}
                </td>
              </>
            ) : null}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-line-strong border-t font-medium">
          <td className="px-4 py-2.5">Total</td>
          <td className="text-fg-muted px-4 py-2.5 text-right font-mono tabular-nums">
            {formatHours(totalMs)}
          </td>
          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
            {decimalHours(billed ? totalBilledMs : totalMs)}
          </td>
          {priced ? (
            <>
              <td />
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {totals?.map((total) => (
                  <span key={total.currency} className="block">
                    {money(total.amount, total.currency)}
                  </span>
                ))}
              </td>
            </>
          ) : null}
        </tr>
      </tfoot>
    </table>
  );
}
