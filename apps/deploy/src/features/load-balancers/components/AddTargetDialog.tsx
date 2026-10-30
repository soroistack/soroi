import type { LoadBalancerDetailData } from "~/features/load-balancers/load-balancer-types";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

interface AddTargetDialogProps {
  candidates: LoadBalancerDetailData["candidates"];
  hasNetwork: boolean;
  onAdd: (input: {
    serverId: string;
    usePrivateIp: boolean;
  }) => Promise<boolean>;
}

export function AddTargetDialog({
  candidates,
  hasNetwork,
  onAdd,
}: AddTargetDialogProps) {
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [usePrivateIp, setUsePrivateIp] = useState(false);
  const [saving, setSaving] = useState(false);
  const server = candidates.find((entry) => entry.id === serverId);

  async function submit() {
    if (!server) return;
    setSaving(true);
    try {
      if (await onAdd({ serverId: server.id, usePrivateIp })) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setServerId(candidates[0]?.id ?? "");
          setUsePrivateIp(false);
        }
      }}
      trigger={
        <Button variant="secondary" disabled={candidates.length === 0}>
          <Plus />
          Add server
        </Button>
      }
      title="Add a target server"
      description="The load balancer sends traffic to this server on every service port. Free."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Server">
          <Select
            items={candidates.map((entry) => ({
              value: entry.id,
              label: entry.name,
              detail: entry.location,
            }))}
            value={serverId}
            onValueChange={setServerId}
          />
        </Field>
        <Switch
          label="Use the private IP"
          checked={usePrivateIp}
          disabled={!hasNetwork || !server?.sharesNetwork}
          onCheckedChange={setUsePrivateIp}
        />
        {hasNetwork && server && !server.sharesNetwork ? (
          <p className="text-fg-muted text-sm">
            This server is not in the load balancer's network, so it gets
            traffic on its public IP.
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={!server}
          >
            Add server
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
