export const WEBHOOK_EVENTS = ["push", "merge_request"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const webhookEventLabels: Record<WebhookEvent, string> = {
  push: "Pushes",
  merge_request: "Merge requests",
};
