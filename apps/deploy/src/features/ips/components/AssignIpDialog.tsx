import type { IpRow, IpServer } from "~/features/ips/ip-types";
import { useState } from "react";
import { networkZoneOf } from "~/features/networks/networks";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";

// Mount it while open, so each IP starts with a fresh choice.
interface AssignIpDialogProps {
  ip: IpRow;
  servers: IpServer[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Resolves true when the IP was assigned.
  onAssign: (serverId: string) => Promise<boolean>;
}

// Why a server cannot take this IP, or null when it can.
function blockedReason(ip: IpRow, server: IpServer) {
  if (ip.kind === "floating") {
    return networkZoneOf(server.location) === networkZoneOf(ip.location)
      ? null
      : "other network zone";
  }
  if (server.location !== ip.location) return "other location";
  if (ip.type === "ipv4" ? server.hasIpv4 : server.hasIpv6) return "has one";
  if (server.status !== "off") return "power off first";
  return null;
}

export function AssignIpDialog({
  ip,
  servers,
  open,
  onOpenChange,
  onAssign,
}: AssignIpDialogProps) {
  const choices = servers
    .filter((server) => server.id !== ip.server?.id)
    .map((server) => ({ server, reason: blockedReason(ip, server) }));
  const [picked, setPicked] = useState<string | null>(null);
  const serverId =
    picked ??
    choices.find((choice) => choice.reason === null)?.server.id ??
    null;
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!serverId) return;
    setPending(true);
    try {
      if (await onAssign(serverId)) onOpenChange(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Assign ${ip.ip}`}
      description={
        ip.kind === "primary"
          ? "A primary IP goes to a powered-off server in its location. Free."
          : "A floating IP goes to any server in its home network zone. Free."
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Server">
          <Select
            placeholder={choices.length === 0 ? "No servers" : "Pick a server"}
            items={choices.map(({ server, reason }) => ({
              value: server.id,
              label: server.name,
              detail: reason ?? server.location,
              disabled: reason !== null,
            }))}
            value={serverId}
            onValueChange={setPicked}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={!serverId}
            onClick={() => void submit()}
          >
            Assign IP
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
