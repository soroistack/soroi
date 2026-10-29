import { ShieldCheck } from "lucide-react";
import { EGRESS_GUARD_NOTE } from "~/features/firewalls/firewalls";

// Orbit's own firewall is on every server but never listed. This line says what it does.
export function EgressGuardNote() {
  return (
    <p className="text-fg-muted flex items-center gap-2 text-sm">
      <ShieldCheck className="text-ion size-4 shrink-0" aria-hidden />
      {EGRESS_GUARD_NOTE}
    </p>
  );
}
