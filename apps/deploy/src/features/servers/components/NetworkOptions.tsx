import { formatCents } from "~/features/billing/format-money";
import { Switch } from "~/ui/Switch";

interface NetworkOptionsProps {
  value: { publicIpv4: boolean; publicIpv6: boolean; backups: boolean };
  prices: { ipv4: number | null; ipv6: number | null; backups: number | null };
  backupPercent: number;
  onChange: (
    next: Partial<{
      publicIpv4: boolean;
      publicIpv6: boolean;
      backups: boolean;
    }>,
  ) => void;
}

function price(cents: number | null) {
  if (cents === null) return "—";
  return cents === 0 ? "free" : `+${formatCents(cents)}/mo`;
}

export function NetworkOptions({
  value,
  prices,
  backupPercent,
  onChange,
}: NetworkOptionsProps) {
  const rows = [
    {
      key: "publicIpv4" as const,
      label: "Public IPv4",
      hint: "Reachable from everywhere. Counts toward your IPv4 quota.",
      cents: prices.ipv4,
    },
    {
      key: "publicIpv6" as const,
      label: "Public IPv6",
      hint: "A /64 network for the server.",
      cents: prices.ipv6,
    },
    {
      key: "backups" as const,
      label: "Daily backups",
      hint: `Hetzner keeps the last 7. Adds ${backupPercent}% to the server price.`,
      cents: prices.backups,
    },
  ];

  return (
    <ul className="divide-line flex flex-col divide-y">
      {rows.map((row) => (
        <li
          key={row.key}
          className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
        >
          <Switch
            checked={value[row.key]}
            onCheckedChange={(checked) => onChange({ [row.key]: checked })}
            label={
              <span className="flex flex-col">
                <span className="text-fg">{row.label}</span>
                <span className="text-fg-subtle text-xs">{row.hint}</span>
              </span>
            }
          />
          <span className="text-fg-muted shrink-0 font-mono text-xs tabular-nums">
            {price(row.cents)}
          </span>
        </li>
      ))}
    </ul>
  );
}
