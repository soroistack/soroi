import type { JsonValue } from "~/features/audit/audit";
import { planCostText } from "~/features/approvals/approvals";
import { formatAuditValue } from "~/features/audit/components/audit-display";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";

export function AuditDetailValue({
  name,
  value,
}: {
  name: string;
  value: JsonValue;
}) {
  const format = useFormat();
  const t = useT();
  if (name === "planId" && typeof value === "string") {
    return <span className="text-fg font-mono break-all">{value}</span>;
  }
  if (name === "monthlyCents" && typeof value === "number") {
    return (
      <span className="font-mono">
        {planCostText(t, format, { monthlyCents: value })}
      </span>
    );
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
