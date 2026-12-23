export const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "paused",
  "sent",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_LABELS: Record<CampaignStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  paused: "Paused",
  sent: "Sent",
};

// One person of one campaign.
// waiting: not given to Soroi Send yet. posting: the call to Send is open, or its answer got lost.
// accepted: Send has the mail. canceling: the person left, and Send must drop the mail.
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

// What the results page shows. Several states mean the same to a reader.
export const RESULT_GROUPS = {
  delivered: { label: "Delivered", statuses: ["delivered", "complained"] },
  underway: {
    label: "On the way",
    statuses: ["waiting", "posting", "accepted", "canceling"],
  },
  bounced: { label: "Bounced", statuses: ["bounced"] },
  unsent: { label: "Not sent", statuses: ["skipped", "failed"] },
} as const satisfies Record<
  string,
  { label: string; statuses: readonly RecipientStatus[] }
>;
export type ResultGroup = keyof typeof RESULT_GROUPS;
export const RESULT_GROUP_NAMES = Object.keys(RESULT_GROUPS) as ResultGroup[];
