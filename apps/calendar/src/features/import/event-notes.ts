import { cleanHtml } from "@soroi/suite/clean-html";

const HTML =
  /<\/?(?:a|b|br|div|i|li|ol|p|span|strong|u|ul|html|body)\b[^<>]*>/i;
const LINK = /<a\b[^<>]*\bhref="(https?:[^"<>\s]*)"[^<>]*>([^<>]*)<\/a>/gi;
const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

/** Google and Outlook write descriptions as HTML. Turns them into the plain notes of an event. */
export function eventNotes(description: string): string {
  if (!HTML.test(description)) return description.trim();
  const text = description
    .replace(LINK, (_, url: string, label: string) =>
      !label.trim() || label.trim() === url ? url : `[${label.trim()}](${url})`,
    )
    .replace(/<li\b[^<>]*>/gi, "\n- ")
    .replace(/<\/(?:p|div|ul|ol)>/gi, "\n");
  return cleanHtml(text)
    .replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity]!)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
