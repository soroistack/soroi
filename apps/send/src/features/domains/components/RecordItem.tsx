import type { DnsRecord } from "~/features/domains/server/service";
import { cn } from "@soroi/ui";
import { RecordValue } from "~/features/domains/components/RecordValue";

const STATES = {
  found: ["Found", "text-add"],
  pending: ["Not found yet", "text-fg-subtle"],
  failed: ["Wrong or missing", "text-del"],
} as const;

export function RecordItem({ record }: { record: DnsRecord }) {
  const [label, tone] = STATES[record.state];
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium">
          {record.type}
          <span className="text-fg-muted font-normal"> {record.purpose}</span>
        </p>
        <span className={cn("text-caption font-medium", tone)}>{label}</span>
      </div>
      <RecordValue label="Name" value={record.name} />
      <RecordValue label="Value" value={record.value} />
      {record.priority ? (
        <RecordValue label="Priority" value={String(record.priority)} />
      ) : null}
    </li>
  );
}
