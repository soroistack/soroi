import { decimalHours, formatHours } from "~/features/clock/duration";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";
import { formatEuros } from "~/features/projects/money";

const money = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? "" : formatEuros(cents);

// With billed on, the first number is the worked time and the second the billed hours of the files.
// With a total amount, the table also shows each row's rate and amount.
export function HoursTable({
  heading,
  rows,
  totalMs,
  totalBilledMs,
  billed,
  totalAmount,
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
  }[];
  totalMs: number;
  totalBilledMs: number;
  billed: boolean;
  totalAmount?: number | null;
}) {
  const { projectOf } = useProjects();
  const priced = totalAmount !== null && totalAmount !== undefined;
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
                  {money(row.hourlyRate)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {money(row.amount)}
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
                {money(totalAmount)}
              </td>
            </>
          ) : null}
        </tr>
      </tfoot>
    </table>
  );
}
