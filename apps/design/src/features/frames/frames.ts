// The URL of an option's own HTML. The version busts the browser cache after each change.
export function frameUrl(
  optionId: string,
  version: number,
  share?: string | null,
) {
  const params = new URLSearchParams({ v: String(version) });
  if (share) params.set("share", share);
  return `/frame/${optionId}?${params}`;
}
