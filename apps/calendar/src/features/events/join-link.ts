// A place that is a web link, like a Soroi Meet meeting, gets a Join button. Only http(s).
export function joinLink(place: string) {
  const text = place.trim();
  if (!/^https?:\/\/\S+$/i.test(text)) return null;
  try {
    return new URL(text).toString();
  } catch {
    return null;
  }
}
