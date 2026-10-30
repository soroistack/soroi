import type { LinkableNetwork } from "~/features/servers/server-outputs";
import { Link } from "@tanstack/react-router";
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
  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-label="Private network"
        className="grid gap-2.5 sm:grid-cols-2"
      >
        <OptionTile selected={value === null} onSelect={() => onChange(null)}>
          <span className="text-fg text-sm">No private network</span>
          <span className="text-fg-subtle text-xs">
            Attach one later from Networks.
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
          No network has a subnet in {zone ?? "this zone"}.{" "}
          <Link to="/networks" className="text-fg-muted underline">
            Create one in Networks
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
