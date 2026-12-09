import type { ServerDetailData } from "~/features/servers/server-outputs";
import { ShieldHalf } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";
import { CopyButton } from "~/ui/CopyButton";

export function ServerNetworkCard({ server }: { server: ServerDetailData }) {
  const t = useT();
  return (
    <Card title={t("servers.serverNetworkCard.network")}>
      <div className="flex flex-col gap-4 text-sm">
        {server.addresses.length === 0 ? (
          <p className="text-fg-muted">
            {t("servers.serverNetworkCard.noPublicIp")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {server.addresses.map((entry) => (
              <li key={entry.family} className="flex flex-col gap-0.5">
                <span className="text-fg-subtle text-xs">{entry.family}</span>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-fg truncate font-mono text-[0.8125rem]">
                    {entry.address}
                  </span>
                  <CopyButton
                    value={entry.address}
                    label={t("servers.serverNetworkCard.address", {
                      family: entry.family,
                    })}
                  />
                </span>
                <span className="text-fg-subtle truncate font-mono text-xs">
                  {t("servers.serverNetworkCard.rdns")}
                  {entry.reverseDns ?? t("servers.serverNetworkCard.notSet")}
                </span>
              </li>
            ))}
          </ul>
        )}
        {server.privateNetworks.length > 0 ? (
          <div className="border-line flex flex-col gap-2 border-t pt-3">
            <span className="text-fg-subtle text-xs">
              {t("servers.serverNetworkCard.privateNetworks")}
            </span>
            {server.privateNetworks.map((network) => (
              <div key={network.ip} className="flex justify-between gap-3">
                <span className="text-fg">{network.name}</span>
                <span className="text-fg font-mono text-[0.8125rem]">
                  {network.ip}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        <div className="border-line flex flex-col gap-2 border-t pt-3">
          <span className="text-fg-subtle text-xs">
            {t("servers.serverNetworkCard.firewalls")}
          </span>
          <ul className="flex flex-wrap gap-1.5">
            {server.firewalls.map((firewall, index) => (
              <li key={firewall.id ?? `system-${index}`}>
                <Badge tone={firewall.system ? "neutral" : "ion"}>
                  <ShieldHalf aria-hidden className="size-3" />
                  {firewall.name}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
        {server.volumes.length > 0 ? (
          <div className="border-line flex flex-col gap-2 border-t pt-3">
            <span className="text-fg-subtle text-xs">
              {t("servers.serverNetworkCard.volumes")}
            </span>
            {server.volumes.map((volume) => (
              <div key={volume.id} className="flex justify-between gap-3">
                <span className="text-fg">{volume.name}</span>
                <span className="text-fg-muted font-mono text-[0.8125rem]">
                  {t("servers.serverNetworkCard.gb", { sizeGb: volume.sizeGb })}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
