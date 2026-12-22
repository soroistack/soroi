export const BRIDGE_SERVICES = ["telegram", "discord", "slack"] as const;
export type BridgeService = (typeof BRIDGE_SERVICES)[number];

export const SERVICE_NAMES: Record<BridgeService, string> = {
  telegram: "Telegram",
  discord: "Discord",
  slack: "Slack",
};
