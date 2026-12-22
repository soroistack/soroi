export const BRIDGE_SERVICES = ["telegram", "discord", "slack"] as const;
export type BridgeService = (typeof BRIDGE_SERVICES)[number];

export const SERVICE_NAMES: Record<BridgeService, string> = {
  telegram: "Telegram",
  discord: "Discord",
  slack: "Slack",
};

/** Services that tell Chat which channels a bot can link. A Telegram group is linked with a code. */
export const LISTED_SERVICES = ["discord", "slack"] as const;
export type ListedService = (typeof LISTED_SERVICES)[number];
