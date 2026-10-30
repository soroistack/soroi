import type { LoadBalancerTarget } from "~/features/load-balancers/load-balancer-types";
import { Link } from "@tanstack/react-router";
import { Unlink } from "lucide-react";
import { HealthDot } from "~/features/load-balancers/components/HealthDot";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";

interface TargetListProps {
  targets: LoadBalancerTarget[];
  disabled: boolean;
  onRemove: (serverId: string) => void;
}

export function TargetList({ targets, disabled, onRemove }: TargetListProps) {
  return (
    <GlassPanel>
      <ul className="divide-line divide-y">
        {targets.map((target, index) => (
          <li
            key={target.server?.id ?? index}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5"
          >
            {target.server ? (
              <Link
                to="/servers/$serverId"
                params={{ serverId: target.server.id }}
                className="text-fg min-w-36 font-medium hover:underline"
              >
                {target.server.name}
              </Link>
            ) : (
              <span className="text-fg-muted min-w-36">Unknown server</span>
            )}
            <HealthDot health={target.health} />
            <span className="text-fg-muted text-sm">
              {target.usePrivateIp ? "Private IP" : "Public IP"}
            </span>
            <span className="flex flex-wrap gap-2">
              {target.ports.map((port) => (
                <span
                  key={port.listenPort}
                  className="text-fg-subtle font-mono text-xs"
                >
                  :{port.listenPort} {port.status}
                </span>
              ))}
            </span>
            {target.server ? (
              <IconButton
                size="sm"
                className="ml-auto"
                label={`Remove ${target.server.name}`}
                icon={<Unlink />}
                disabled={disabled}
                onClick={() => {
                  if (target.server) onRemove(target.server.id);
                }}
              />
            ) : null}
          </li>
        ))}
        {targets.length === 0 ? (
          <li className="text-fg-muted px-5 py-4 text-sm">
            No targets. Add a server to receive traffic.
          </li>
        ) : null}
      </ul>
    </GlassPanel>
  );
}
