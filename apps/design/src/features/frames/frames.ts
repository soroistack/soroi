// The URL of a screen's page. The key changes with the screen and with the board's components,
// so the browser loads it again after each push.
export function frameUrl(screenId: string, key: string, share?: string | null) {
  const params = new URLSearchParams({ v: key });
  if (share) params.set("share", share);
  return `/frame/${screenId}?${params}`;
}

export function frameKey(
  screen: { version: number },
  board: { componentsVersion: number },
) {
  return `${screen.version}.${board.componentsVersion}`;
}
