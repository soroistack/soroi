// The states of one e-mail, from the API call to the answer of the receiving server.
export const EMAIL_STATUSES = [
  "queued",
  "sending",
  "canceled",
  "failed",
  "suppressed",
  "sent",
  "delivery_delayed",
  "delivered",
  "bounced",
  "complained",
] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

// What happened to an e-mail, one row per recipient where SES tells which one.
export const EVENT_TYPES = [
  "sent",
  "delivered",
  "delivery_delayed",
  "bounced",
  "complained",
  "suppressed",
  "failed",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const STATUS_LABELS: Record<EmailStatus, string> = {
  queued: "Queued",
  sending: "Sending",
  canceled: "Canceled",
  failed: "Failed",
  suppressed: "Suppressed",
  sent: "Sent",
  delivery_delayed: "Delayed",
  delivered: "Delivered",
  bounced: "Bounced",
  complained: "Complained",
};

// SES events come in any order, and an e-mail can have several recipients.
// The status shows the event that matters most, so a later "delivered" does not hide a bounce.
export const EVENT_RANK: Record<EventType, number> = {
  sent: 1,
  delivery_delayed: 2,
  delivered: 3,
  suppressed: 0,
  failed: 4,
  bounced: 5,
  complained: 6,
};
