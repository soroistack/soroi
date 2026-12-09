import type { ServerTypeOption } from "~/features/servers/server-outputs";
import {
  formatCents,
  formatHourlyMillicents,
} from "~/features/billing/format-money";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { formatTraffic } from "~/features/servers/format-metrics";
import { lastInStockLabel } from "~/features/servers/stock-wait";
import { useFormat } from "~/features/i18n/use-t";

interface ServerTypeTileProps {
  type: ServerTypeOption;
  location: string;
  city: string;
  selected: boolean;
  onSelect: () => void;
}

export function ServerTypeTile({
  type,
  location,
  city,
  selected,
  onSelect,
}: ServerTypeTileProps) {
  const format = useFormat();
  const t = useT();
  const price = type.prices.find((entry) => entry.location === location);
  const orderable = type.availableIn.includes(location) && price !== undefined;
  const now = useNow();
  const lastStock = type.lastInStock.find(
    (entry) => entry.location === location,
  );
  const queueable =
    !orderable && type.queueableIn.includes(location) && price !== undefined;
  const disabledReason =
    type.locked ??
    t("servers.serverTypeTile.notAvailableIn", { city });
  const specs = [
    { label: "vCPU", value: type.cores },
    { label: "RAM", value: `${type.memoryGb} GB` },
    { label: t("servers.serverTypeTile.disk"), value: `${type.diskGb} GB` },
    {
      label: t("servers.serverTypeTile.traffic"),
      value: formatTraffic(price?.includedTrafficBytes ?? null),
    },
  ];

  return (
    <OptionTile
      selected={selected}
      disabled={!(orderable || queueable) || type.locked !== null}
      disabledReason={disabledReason}
      onSelect={onSelect}
      className="grid grid-cols-[minmax(4.5rem,auto)_1fr_auto] items-center gap-x-4 gap-y-1"
    >
      <span className="text-fg font-mono text-sm font-medium uppercase">
        {type.name}
      </span>
      <dl className="text-fg-muted grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-4">
        {specs.map((spec) => (
          <div key={spec.label} className="flex items-baseline gap-1.5">
            <dt className="text-fg-subtle">{spec.label}</dt>
            <dd className="text-fg font-mono tabular-nums">{spec.value}</dd>
          </div>
        ))}
      </dl>
      <span className="flex flex-col items-end">
        {price && (orderable || queueable) ? (
          <>
            <span className="text-fg font-mono text-sm tabular-nums">
              {format.money(price.monthlyCents)}
              <span className="text-fg-subtle text-xs">
                {t("servers.serverTypeTile.mo")}
              </span>
            </span>
            {queueable && type.locked === null ? (
              <>
                <span className="text-flare text-[0.6875rem]">
                  {t("servers.serverTypeTile.outOfStockQueue")}
                </span>
                {lastStock ? (
                  <span className="text-fg-subtle text-right text-xs">
                    {lastInStockLabel(t, format, lastStock, now)}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-fg-subtle font-mono text-[0.6875rem] tabular-nums">
                {format.perHour(price.hourlyMillicents)}
              </span>
            )}
          </>
        ) : (
          <span className="text-fg-subtle text-xs">
            {type.locked
              ? t("servers.serverTypeTile.locked")
              : t("servers.serverTypeTile.notIn", { city })}
          </span>
        )}
      </span>
    </OptionTile>
  );
}
