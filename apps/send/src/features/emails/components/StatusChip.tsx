import type { EmailStatus } from "~/features/emails/email-status";
import { cn } from "@soroi/ui";
import { STATUS_LABELS } from "~/features/emails/email-status";

const TONES: Record<EmailStatus, string> = {
  queued: "bg-raised text-fg-muted",
  sending: "bg-raised text-fg-muted",
  canceled: "bg-raised text-fg-muted",
  sent: "bg-accent/15 text-accent",
  delivery_delayed: "bg-accent/15 text-accent",
  delivered: "bg-add-bg text-add",
  suppressed: "bg-plasma/12 text-plasma",
  failed: "bg-del-bg text-del",
  bounced: "bg-del-bg text-del",
  complained: "bg-del-bg text-del",
};

export function StatusChip({ status }: { status: EmailStatus }) {
  return (
    <span
      className={cn(
        "text-caption rounded-chip inline-flex shrink-0 px-2 py-0.5 font-medium",
        TONES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
