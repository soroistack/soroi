export interface Deprecation {
  announcedAt: string;
  unavailableAfter: string;
}

export function toDeprecation(
  raw: { announced: string; unavailable_after: string } | null | undefined,
): Deprecation | null {
  if (!raw) return null;
  return {
    announcedAt: raw.announced,
    unavailableAfter: raw.unavailable_after,
  };
}
