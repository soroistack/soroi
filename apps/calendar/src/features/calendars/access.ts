export const ACCESS_LEVELS = ["none", "view", "edit"] as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const accessLabels: Record<AccessLevel, string> = {
  none: "No access",
  view: "See events",
  edit: "Change events",
};
