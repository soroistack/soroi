import type { FirewallDetailData } from "~/features/firewalls/firewall-types";
import { useState } from "react";
import { ShieldPlus } from "lucide-react";
import { MAX_FIREWALLS_PER_SERVER } from "~/features/firewalls/firewalls";
import { useT } from "~/features/i18n/use-t";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { Dialog } from "~/ui/Dialog";

interface ApplyFirewallDialogProps {
  candidates: FirewallDetailData["candidates"];
  // Resolves true when the firewall was applied.
  onApply: (serverIds: string[]) => Promise<boolean>;
}

export function ApplyFirewallDialog({
  candidates,
  onApply,
}: ApplyFirewallDialogProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    try {
      if (await onApply(selected)) setOpen(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSelected([]);
      }}
      trigger={
        <Button size="sm" disabled={candidates.length === 0}>
          <ShieldPlus />
          {t("firewalls.applyFirewallDialog.applyToServers")}
        </Button>
      }
      title={t("firewalls.applyFirewallDialog.applyToServers")}
      description={t("firewalls.applyFirewallDialog.limit", {
        max: MAX_FIREWALLS_PER_SERVER,
      })}
    >
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col gap-2">
          {candidates.map((server) => {
            const full = server.firewallCount >= MAX_FIREWALLS_PER_SERVER;
            return (
              <li
                key={server.id}
                className="flex items-center justify-between gap-4"
              >
                <Checkbox
                  label={server.name}
                  disabled={full}
                  checked={selected.includes(server.id)}
                  onCheckedChange={(checked) =>
                    setSelected((current) =>
                      checked
                        ? [...current, server.id]
                        : current.filter((id) => id !== server.id),
                    )
                  }
                />
                <span className="text-fg-subtle font-mono text-xs">
                  {full
                    ? t("firewalls.applyFirewallDialog.limitReached")
                    : server.location}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("firewalls.applyFirewallDialog.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={selected.length === 0}
            onClick={() => void submit()}
          >
            {t("firewalls.applyFirewallDialog.applyFirewall")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
