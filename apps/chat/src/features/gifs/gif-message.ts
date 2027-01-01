// A GIF is a normal message whose whole text is one link: "[GIF: title](https://static.klipy.com/...)".
// Sync, webhooks and MCP carry it as text. Only KLIPY's media hosts show inline.
const MEDIA_URL = /^https:\/\/static\d*\.klipy\.com\/[^\s()]+$/;
const GIF_BODY = /^\[(GIF: [^[\]\n]*)\]\(([^\s()]+)\)$/;

export function isKlipyMedia(url: string) {
  return MEDIA_URL.test(url);
}

// Without "@", so a title never mentions a member.
export function gifBody(gif: { title: string; url: string }) {
  return `[GIF: ${gif.title.replace(/[[\]@\s]+/g, " ").trim()}](${gif.url})`;
}

export function gifOf(body: string) {
  const match = GIF_BODY.exec(body);
  return match && isKlipyMedia(match[2]!)
    ? { label: match[1]!, url: match[2]! }
    : null;
}
