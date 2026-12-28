import type { ReportData } from "~/features/reports/report-types";
import { Panel } from "~/features/issues/components/Panel";

export function ReportFacts({ report }: { report: ReportData }) {
  const rows: [string, string | null][] = [
    ["Email", report.email],
    ["Release", report.release],
    ["Environment", report.environment],
    ["Platform", report.platform],
    ["SDK", report.sdk],
    ...Object.entries(report.tags),
  ];
  return (
    <Panel title="Details">
      <dl className="flex flex-col gap-3">
        {rows
          .filter((row): row is [string, string] => Boolean(row[1]))
          .map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-caption text-fg-muted">{label}</dt>
              <dd className="font-mono text-xs leading-5 break-all">{value}</dd>
            </div>
          ))}
      </dl>
    </Panel>
  );
}
