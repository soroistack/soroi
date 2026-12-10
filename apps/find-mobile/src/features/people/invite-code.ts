/** The code from an invite link (`https://map.soroi.dev/share/<code>`), or a bare code. */
export function inviteCode(text: string): string | null {
  const trimmed = text.trim();
  const fromLink = trimmed.match(/\/share\/([\w-]{16,64})(?:[?#/]|$)/);
  if (fromLink) return fromLink[1]!;
  return /^[\w-]{16,64}$/.test(trimmed) ? trimmed : null;
}
