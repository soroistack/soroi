import type { JsonValue } from "~/features/audit/audit";
import { formatMonthlyCents } from "~/features/approvals/approvals";
import { formatAuditValue } from "~/features/audit/components/audit-display";

export function AuditDetailValue({
  name,
  value,
}: {
  name: string;
  value: JsonValue;
}) {
  if (name === "planId" && typeof value === "string") {
    return <span className="text-fg font-mono break-all">{value}</span>;
  }
  if (name === "monthlyCents" && typeof value === "number") {
    return <span className="font-mono">{formatMonthlyCents(value)}</span>;
  }
  if (Array.isArray(value)) {
    return (
      <ul className="flex flex-col gap-0.5">
        {value.map((item, index) => (
          <li key={index}>{formatAuditValue(item)}</li>
        ))}
      </ul>
    );
  }
  return <span className="break-words">{formatAuditValue(value)}</span>;
}
