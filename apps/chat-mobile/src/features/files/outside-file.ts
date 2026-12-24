const FILE = /^\/api\/bridges\/files\/([0-9a-f-]{36})\/(\d{1,3})$/;

/** The file of a message from Slack, Discord or Telegram when this link points at one, else null. */
export function outsideFileOf(base: string, href: string) {
  if (!href.startsWith(`${base}/`)) return null;
  const path = href.slice(base.length);
  const match = FILE.exec(path);
  return match ? { id: `${match[1]}-${match[2]}`, path } : null;
}
