import type { BlockReason } from "~/features/blocks/block-reason";

export const CONTACT_STATUSES = [
  "subscribed",
  "no-consent",
  "unsubscribed",
  "bounced",
  "complained",
] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const CONTACT_LABELS: Record<ContactStatus, string> = {
  subscribed: "Gets mail",
  "no-consent": "No consent",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
  complained: "Reported spam",
};

export function contactStatus(row: {
  blocked: BlockReason | null;
  consentAt: Date | null;
}): ContactStatus {
  return row.blocked ?? (row.consentAt ? "subscribed" : "no-consent");
}
