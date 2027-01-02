import type { InvoiceDocument } from "~/features/billing/billing";
import { suiteApps } from "@soroi/suite/apps";
import { formatCents } from "~/ui/format-money";

export function InvoiceLines({
  app,
  lines,
}: {
  app: string | null;
  lines: InvoiceDocument["lines"];
}) {
  const name = suiteApps.find(({ id }) => id === app)?.name;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="bg-raised text-fg-muted">
          <th className="rounded-l-control px-4 py-2 text-left font-medium">
            {name ? `Soroi ${name}` : "Soroi"}
          </th>
          <th className="rounded-r-control px-4 py-2 text-right font-medium whitespace-nowrap">
            Without VAT
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <tr key={index} className="break-inside-avoid align-top">
            <td className="px-4 pt-3 break-words">{line.description}</td>
            <td className="px-4 pt-3 text-right tabular-nums">
              {formatCents(line.netCents)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
