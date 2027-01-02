export const NEWSLETTER_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "paused",
  "sent",
] as const;
export type NewsletterStatus = (typeof NEWSLETTER_STATUSES)[number];

export const NEWSLETTER_LABELS: Record<NewsletterStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  paused: "Paused",
  sent: "Sent",
};

export const RECIPIENT_STATUSES = [
  "waiting",
  "posting",
  "accepted",
  "canceling",
  "skipped",
  "failed",
  "delivered",
  "bounced",
  "complained",
] as const;
export type RecipientStatus = (typeof RECIPIENT_STATUSES)[number];

export const RESULT_GROUPS = {
  delivered: { label: "Delivered", statuses: ["delivered", "complained"] },
  underway: {
    label: "On the way",
    statuses: ["waiting", "posting", "accepted", "canceling"],
  },
  bounced: { label: "Bounced", statuses: ["bounced"] },
  complained: { label: "Reported spam", statuses: ["complained"] },
  unsent: { label: "Not sent", statuses: ["skipped", "failed"] },
} as const satisfies Record<
  string,
  { label: string; statuses: readonly RecipientStatus[] }
>;
export type ResultGroup = keyof typeof RESULT_GROUPS;
export const RESULT_GROUP_NAMES = Object.keys(RESULT_GROUPS) as ResultGroup[];
