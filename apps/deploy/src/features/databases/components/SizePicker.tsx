import type { DatabaseCreateOptions } from "~/features/databases/database-types";
import type { DatabaseSize } from "~/features/databases/databases";
import { formatCents } from "~/features/billing/format-money";
import { SIZE_LABEL_KEYS } from "~/features/databases/database-status";
import { useFormat } from "~/features/i18n/use-t";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";

interface SizePickerProps {
  sizes: DatabaseCreateOptions["sizes"];
  location: string;
  value: DatabaseSize;
  onChange: (size: DatabaseSize) => void;
}

// The simple presets only. Extra large stays available through resize and MCP.
const OFFERED: readonly DatabaseSize[] = ["small", "medium", "large"];

export function SizePicker({
  sizes,
  location,
  value,
  onChange,
}: SizePickerProps) {
  const t = useT();
  const format = useFormat();
  return (
    <div
      role="radiogroup"
      aria-label={t("databases.sizePicker.size")}
      className="grid gap-2 sm:grid-cols-3"
    >
      {sizes
        .filter((size) => OFFERED.includes(size.name))
        .map((size) => {
          const price = size.prices.find(
            (entry) => entry.location === location,
          );
          return (
            <OptionTile
              key={size.name}
              selected={value === size.name}
              disabled={!price}
              disabledReason={t(
                "databases.sizePicker.notAvailableInThis",
              )}
              onSelect={() => onChange(size.name)}
            >
              <span className="text-fg text-sm font-medium">
                {t(SIZE_LABEL_KEYS[size.name])}
              </span>
              <span className="text-fg-muted text-[0.8125rem]">
                {size.cores ?? "?"} {t("databases.sizePicker.vcpu")}{" "}
                {size.memoryGb ?? "?"}{" "}
                {t("databases.sizePicker.gbRamGbDisk", {
                  volumeGb: size.volumeGb,
                })}
              </span>
              <span className="text-fg font-mono text-sm tabular-nums">
                {price
                  ? `${format.money(price.monthlyCents)}/mo`
                  : t("databases.sizePicker.notHere")}
              </span>
            </OptionTile>
          );
        })}
    </div>
  );
}
