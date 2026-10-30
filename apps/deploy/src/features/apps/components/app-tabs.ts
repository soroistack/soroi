export const APP_TABS = [
  "deploys",
  "settings",
  "environment",
  "domains",
  "ci",
  "metrics",
] as const;
export type AppTab = (typeof APP_TABS)[number];

export const DEPLOYS_PAGE_SIZE = 20;
