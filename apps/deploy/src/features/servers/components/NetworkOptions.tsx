import type { Format } from "~/features/i18n/format";
import type { Translate } from "~/features/i18n/translator";
import { formatCents } from "~/features/billing/format-money";
import { Switch } from "~/ui/Switch";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";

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

function price(t: Translate, format: Format, cents: number | null) {
  if (cents === null) return "—";
  return cents === 0
    ? t("servers.networkOptions.free")
    : `+${t("common.perMonth", { price: format.money(cents) })}`;
}

export function NetworkOptions({
  value,
  prices,
  backupPercent,
  onChange,
}: NetworkOptionsProps) {
  const format = useFormat();
  const t = useT();
  const rows = [
    {
      key: "publicIpv4" as const,
      label: t("servers.networkOptions.publicIpv4"),
      hint: t("servers.networkOptions.reachableFromEverywhereApps"),
      cents: prices.ipv4,
    },
    {
      key: "publicIpv6" as const,
      label: t("servers.networkOptions.publicIpv6"),
      hint: "A /64 network for the server.",
      cents: prices.ipv6,
    },
    {
      key: "backups" as const,
      label: t("servers.networkOptions.dailyBackups"),
      hint: t("servers.networkOptions.backupsHint", { percent: backupPercent }),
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
            {price(t, format, row.cents)}
          </span>
        </li>
      ))}
    </ul>
  );
}
