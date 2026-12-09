import type { LinkableNetwork } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";

interface PrivateNetworkPickerProps {
  // Only networks with a subnet in the location's network zone.
  networks: LinkableNetwork[];
  zone: string | null;
  value: string | null;
  onChange: (networkId: string | null) => void;
}

export function PrivateNetworkPicker({
  networks,
  zone,
  value,
  onChange,
}: PrivateNetworkPickerProps) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-label={t("servers.privateNetworkPicker.privateNetwork")}
        className="grid gap-2.5 sm:grid-cols-2"
      >
        <OptionTile selected={value === null} onSelect={() => onChange(null)}>
          <span className="text-fg text-sm">
            {t("servers.privateNetworkPicker.noPrivateNetwork")}
          </span>
          <span className="text-fg-subtle text-xs">
            {t("servers.privateNetworkPicker.publicIpsAreEnough")}
          </span>
        </OptionTile>
        {networks.map((network) => (
          <OptionTile
            key={network.id}
            selected={value === network.id}
            onSelect={() => onChange(network.id)}
          >
            <span className="text-fg text-sm">{network.name}</span>
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {network.ipRange}
            </span>
          </OptionTile>
        ))}
      </div>
      {networks.length === 0 ? (
        <p className="text-fg-subtle text-xs">
          {zone
            ? t("servers.privateNetworkPicker.noNetworkHasA", { zone })
            : t("servers.privateNetworkPicker.noNetworkInThisZone")}
        </p>
      ) : null}
    </div>
  );
}
