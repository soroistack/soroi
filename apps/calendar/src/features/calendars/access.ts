export const ACCESS_LEVELS = ["none", "view", "edit"] as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const accessLabels: Record<AccessLevel, string> = {
  none: "No access",
  view: "See events",
  edit: "Change events",
};

const rank: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2 };

// A person gets the stronger of the workspace level and their own share.
export function strongest(...levels: (AccessLevel | null | undefined)[]) {
  return levels.reduce<AccessLevel>(
    (best, level) => (level && rank[level] > rank[best] ? level : best),
    "none",
  );
}
