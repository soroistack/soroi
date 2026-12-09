import type { CreateOptionsData } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";

interface LocationPickerProps {
  locations: CreateOptionsData["locations"];
  value: string;
  onChange: (code: string) => void;
}

export function LocationPicker({
  locations,
  value,
  onChange,
}: LocationPickerProps) {
  const t = useT();
  return (
    <div
      role="radiogroup"
      aria-label={t("servers.locationPicker.location")}
      className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3"
    >
      {locations.map((location) => {
        const empty = location.availableTypes === 0;
        return (
          <OptionTile
            key={location.code}
            selected={location.code === value}
            disabled={empty}
            disabledReason={t("servers.locationPicker.noServerTypesAre")}
            onSelect={() => onChange(location.code)}
            className="flex-row items-center gap-3"
          >
            <span className="rounded-chip border-line text-ion grid h-9 w-12 shrink-0 place-items-center border font-mono text-sm">
              {location.code}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-fg truncate text-sm">
                {location.city}
                <span className="text-fg-subtle">, {location.country}</span>
              </span>
              <span className="text-fg-subtle truncate font-mono text-xs">
                {empty
                  ? t("servers.locationPicker.soldOut")
                  : t("servers.locationPicker.types", {
                      count: location.availableTypes,
                      zone: location.networkZone,
                    })}
              </span>
            </span>
          </OptionTile>
        );
      })}
    </div>
  );
}
