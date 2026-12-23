import type { HoursReport } from "~/features/report/server/service";
import { cn } from "@soroi/ui";
import { decimalHours } from "~/features/clock/duration";
import { formatDate, formatRange } from "~/features/clock/zone";
import { COMPANY } from "~/features/landing/demo-hours";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { formatMoney } from "~/features/projects/money";

const number = "py-2 pl-3 text-right tabular-nums";

// The PDF of the export, as a sheet of paper.
export function HoursPaper({
  report,
  fresh,
}: {
  report: HoursReport;
  // The project whose hours have just come in.
  fresh: string | null;
}) {
  const amount = report.totals.map((total) =>
    formatMoney(total.amount, total.currency),
  );
  const figures = [
    ["Hours", decimalHours(report.totalBilledMs)],
    ["Amount", amount[0]],
  ];
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-5 p-5 text-sm sm:p-7">
      <div className="flex justify-between gap-4">
        <span className="font-semibold">{COMPANY}</span>
        <span className="text-fg-muted">Hours report</span>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight">
          {report.client.name}
        </p>
        <p className="text-fg-muted">{formatRange(report.from, report.to)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2.5">
        {figures.map(([label, value]) => (
          <div
            key={label}
            className="time-figure rounded-chip bg-raised/60 px-3 py-2.5"
            data-fresh={fresh ? true : undefined}
          >
            <dt className="text-fg-muted text-xs">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <table className="w-full">
        <thead>
          <tr className="text-fg-muted text-xs">
            <th className="pb-1 text-left font-normal">Project</th>
            <th className="pb-1 text-right font-normal">Hours</th>
            <th className="pb-1 text-right font-normal">Rate</th>
            <th className="pb-1 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody>
          {report.projects.map((item) => (
            <tr
              key={item.id}
              className={cn(item.id === fresh && "text-accent")}
            >
              <td className="py-2">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <ProjectDot color={item.color} />
                  {item.name}
                </span>
              </td>
              <td className={cn(number, item.id === fresh && "font-semibold")}>
                {decimalHours(item.billedMs)}
              </td>
              <td className={cn(number, "text-fg-muted")}>
                {formatMoney(item.hourlyRate ?? 0, "EUR")}
              </td>
              <td className={cn(number, item.id === fresh && "font-semibold")}>
                {formatMoney(item.amount ?? 0, "EUR")}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold">
          <tr>
            <td className="py-2">Total</td>
            <td className={number}>{decimalHours(report.totalBilledMs)}</td>
            <td />
            <td className={number}>{amount[0]}</td>
          </tr>
        </tfoot>
      </table>
      <p className="text-fg-muted text-2xs flex justify-between gap-4">
        <span>Prepared with Soroi Time on {formatDate(report.to, true)}</span>
        <span>Page 1 of 1</span>
      </p>
    </div>
  );
}
