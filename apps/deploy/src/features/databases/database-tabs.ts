// The sections of a database page, in order. The URL keeps the open one.
export const DATABASE_TABS = [
  "connect",
  "overview",
  "backups",
  "settings",
] as const;

export type DatabaseTab = (typeof DATABASE_TABS)[number];
