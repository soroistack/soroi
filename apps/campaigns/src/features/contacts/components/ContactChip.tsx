import type { ContactStatus } from "~/features/contacts/contact-status";
import type { ChipTone } from "~/ui/StatusChip";
import { CONTACT_LABELS } from "~/features/contacts/contact-status";
import { StatusChip } from "~/ui/StatusChip";

const TONES: Record<ContactStatus, ChipTone> = {
  subscribed: "good",
  "no-consent": "active",
  unsubscribed: "quiet",
  bounced: "bad",
  complained: "bad",
};

export function ContactChip({ status }: { status: ContactStatus }) {
  return <StatusChip tone={TONES[status]}>{CONTACT_LABELS[status]}</StatusChip>;
}
