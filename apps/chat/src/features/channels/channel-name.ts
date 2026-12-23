export const MAX_CHANNEL_NAME = 40;

// Channel names are lower case words joined with "-", like "design-review". Letters of any language stay.
export function normalizeChannelName(input: string) {
  return input
    .trim()
    .replace(/^#+/, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, MAX_CHANNEL_NAME);
}
