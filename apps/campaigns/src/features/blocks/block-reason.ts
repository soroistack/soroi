export const BLOCK_REASONS = ["unsubscribed", "bounced", "complained"] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];
