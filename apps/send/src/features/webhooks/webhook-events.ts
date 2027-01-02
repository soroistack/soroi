import type { EventType } from "~/features/emails/email-status";
import { EVENT_TYPES, STATUS_LABELS } from "~/features/emails/email-status";

export type WebhookEvent = EventType | "received";

export const WEBHOOK_EVENTS = [...EVENT_TYPES, "received"] as const;

export const WEBHOOK_EVENT_LABELS: Record<WebhookEvent, string> = {
  ...STATUS_LABELS,
  received: "Received",
};
