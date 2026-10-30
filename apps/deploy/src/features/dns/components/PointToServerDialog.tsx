import type { RecordSetRequest } from "~/features/dns/components/RecordTable";
import type { ZoneServer } from "~/features/dns/dns-types";
import { useState } from "react";
import { Server } from "lucide-react";
import { recordNameSchema } from "~/features/dns/dns";
import { defaultPtrAddress } from "~/features/ips/ips";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

interface PointToServerDialogProps {
  zoneName: string;
  servers: ZoneServer[];
  onSet: (input: RecordSetRequest) => Promise<boolean>;
}

// Fills A and AAAA records from a server's public addresses.
export function PointToServerDialog({
  zoneName,
  servers,
  onSet,
}: PointToServerDialogProps) {
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState(servers[0]?.id ?? "");
  const [name, setName] = useState("@");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const server = servers.find((entry) => entry.id === serverId);

  async function submit() {
    const parsed = recordNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    if (!server) return;
    setError(null);
    setSaving(true);
    try {
      let done = true;
      if (server.ipv4) {
        done = await onSet({
          name: parsed.data,
          type: "A",
          ttl: null,
          values: [server.ipv4],
        });
      }
      if (done && server.ipv6) {
        done = await onSet({
          name: parsed.data,
          type: "AAAA",
          ttl: null,
          values: [defaultPtrAddress(server.ipv6)],
        });
      }
      if (done) setOpen(false);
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
          setName("@");
          setError(null);
        }
      }}
      trigger={
        <Button variant="secondary" disabled={servers.length === 0}>
          <Server />
          Point to server
        </Button>
      }
      title="Point to a server"
      description="Sets the A and AAAA records of a name to the server's public addresses."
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
            items={servers.map((entry) => ({
              value: entry.id,
              label: entry.name,
              detail: entry.ipv4 ?? entry.ipv6 ?? "no public IP",
              disabled: !entry.ipv4 && !entry.ipv6,
            }))}
            value={serverId}
            onValueChange={setServerId}
          />
        </Field>
        <Field label="Name" hint={`"@" is ${zoneName} itself.`} error={error}>
          <Input
            mono
            autoComplete="off"
            spellCheck={false}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        {server ? (
          <dl className="bg-raised/50 rounded-control grid grid-cols-[4rem_1fr] gap-1 px-3 py-2 text-sm">
            <dt className="text-fg-muted">A</dt>
            <dd className="font-mono">{server.ipv4 ?? "none"}</dd>
            <dt className="text-fg-muted">AAAA</dt>
            <dd className="font-mono">
              {server.ipv6 ? defaultPtrAddress(server.ipv6) : "none"}
            </dd>
          </dl>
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
            Set records
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
