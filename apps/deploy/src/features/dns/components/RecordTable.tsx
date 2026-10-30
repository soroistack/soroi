import type { z } from "zod/v4";
import type { DnsRecordType, setRecordInput } from "~/features/dns/dns";
import type { RecordSetRow } from "~/features/dns/dns-types";
import { RecordRow } from "~/features/dns/components/RecordRow";
import { GlassPanel } from "~/ui/GlassPanel";

export type RecordSetRequest = Omit<z.input<typeof setRecordInput>, "zoneId">;

interface RecordTableProps {
  zoneName: string;
  records: RecordSetRow[];
  disabled: boolean;
  onSave: (input: RecordSetRequest) => Promise<boolean>;
  onDelete: (record: { name: string; type: DnsRecordType }) => void;
}

const ORDER = ["SOA", "NS", "A", "AAAA", "CNAME", "MX", "TXT", "SRV", "CAA"];

export function RecordTable({
  zoneName,
  records,
  disabled,
  onSave,
  onDelete,
}: RecordTableProps) {
  const nameKey = (record: RecordSetRow) =>
    record.name === "@" ? "" : record.name;
  const sorted = [...records].sort(
    (a, b) =>
      nameKey(a).localeCompare(nameKey(b)) ||
      ORDER.indexOf(a.type) - ORDER.indexOf(b.type),
  );
  return (
    <GlassPanel>
      <ul
        className="divide-line divide-y"
        aria-label={`Records of ${zoneName}`}
      >
        {sorted.map((record) => (
          <RecordRow
            key={`${record.name}/${record.type}`}
            record={record}
            zoneName={zoneName}
            disabled={disabled}
            onSave={onSave}
            onDelete={() =>
              onDelete({
                name: record.name,
                type: record.type as DnsRecordType,
              })
            }
          />
        ))}
      </ul>
    </GlassPanel>
  );
}
