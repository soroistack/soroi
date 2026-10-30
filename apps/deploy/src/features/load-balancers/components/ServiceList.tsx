import type { ServiceRequest } from "~/features/load-balancers/components/ServiceDialog";
import type {
  LoadBalancerDetailData,
  LoadBalancerService,
} from "~/features/load-balancers/load-balancer-types";
import { Pencil, Trash2 } from "lucide-react";
import { ServiceDialog } from "~/features/load-balancers/components/ServiceDialog";
import { Badge } from "~/ui/Badge";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";

interface ServiceListProps {
  services: LoadBalancerService[];
  certificates: LoadBalancerDetailData["certificateOptions"];
  disabled: boolean;
  onUpdate: (service: ServiceRequest) => Promise<boolean>;
  onDelete: (listenPort: number) => void;
}

function checkLabel(service: LoadBalancerService) {
  const check = service.healthCheck;
  return check.protocol === "http" && check.http
    ? `HTTP ${check.http.path}`
    : `TCP :${check.port}`;
}

export function ServiceList({
  services,
  certificates,
  disabled,
  onUpdate,
  onDelete,
}: ServiceListProps) {
  return (
    <GlassPanel>
      <ul className="divide-line divide-y">
        {services.map((service) => (
          <li
            key={service.listenPort}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5"
          >
            <Badge mono>{service.protocol.toUpperCase()}</Badge>
            <span className="text-fg font-mono text-sm tabular-nums">
              :{service.listenPort} → :{service.destinationPort}
            </span>
            <span className="text-fg-muted text-sm">
              Check {checkLabel(service)}
            </span>
            {service.stickySessions ? (
              <span className="text-fg-muted text-sm">Sticky sessions</span>
            ) : null}
            {service.redirectHttp ? (
              <span className="text-fg-muted text-sm">HTTP redirects</span>
            ) : null}
            {service.certificates.length > 0 ? (
              <span className="text-fg-muted text-sm">
                {service.certificates.map((entry) => entry.name).join(", ")}
              </span>
            ) : null}
            <span className="ml-auto flex gap-1">
              <ServiceDialog
                service={service}
                certificates={certificates}
                onSave={onUpdate}
                trigger={
                  <IconButton
                    size="sm"
                    label={`Edit port ${service.listenPort}`}
                    icon={<Pencil />}
                    disabled={disabled}
                  />
                }
              />
              <IconButton
                size="sm"
                label={`Delete port ${service.listenPort}`}
                icon={<Trash2 />}
                disabled={disabled}
                onClick={() => onDelete(service.listenPort)}
              />
            </span>
          </li>
        ))}
        {services.length === 0 ? (
          <li className="text-fg-muted px-5 py-4 text-sm">
            No services. Add one for each port the load balancer should answer
            on.
          </li>
        ) : null}
      </ul>
    </GlassPanel>
  );
}
