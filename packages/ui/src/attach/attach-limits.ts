import type { AttachItem } from "@soroi/suite";

export type AttachLimits = {
  maxBytes: number;
  // Only these types, with the words for a file of another type. Leave both out to take every type.
  types?: readonly string[];
  wrongType?: string;
};

/** Why the app cannot take a file, or null. The app's server checks the same limits again. */
export function attachProblem(item: AttachItem, limits: AttachLimits) {
  if (item.kind === "folder") return null;
  if (limits.types && !limits.types.includes(item.mime)) return limits.wrongType ?? "Wrong type";
  if (item.size > limits.maxBytes) return `Over ${Math.round(limits.maxBytes / 1024 / 1024)} MB`;
  return null;
}
