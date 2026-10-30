import type { CertificateRow } from "~/features/certificates/certificate-types";
import type { StatusTone } from "~/ui/resource-status";
import { Badge } from "~/ui/Badge";

const STATUSES: Record<
  CertificateRow["status"],
  { label: string; tone: StatusTone }
> = {
  issuing: { label: "Issuing", tone: "flare" },
  ready: { label: "Ready", tone: "ion" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "danger" },
};

export function CertificateStatusBadge({
  status,
}: {
  status: CertificateRow["status"];
}) {
  const entry = STATUSES[status];
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}
