export const APP_TABS = [
  "deploys",
  "logs",
  "settings",
  "environment",
  "database",
  "domains",
  "ci",
  "metrics",
  "ssh",
] as const;
export type AppTab = (typeof APP_TABS)[number];

export const DEPLOYS_PAGE_SIZE = 20;
