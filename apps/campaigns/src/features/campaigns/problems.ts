import type { EmailContent } from "~/features/campaigns/render-email";
import { safeUrl } from "~/features/campaigns/content";

/** What is missing before a campaign can go out, in plain words. */
export function sendProblems(
  content: EmailContent,
  sender: {
    connected: boolean;
    fromName: string;
    fromAddress: string;
    postalAddress: string;
  },
) {
  const problems: string[] = [];
  if (!sender.connected) problems.push("Connect Soroi Send in Settings.");
  if (!sender.fromName || !sender.fromAddress)
    problems.push("Set the sender name and address in Settings.");
  if (!sender.postalAddress)
    problems.push("Set your postal address in Settings. The footer shows it.");
  if (!content.subject.trim()) problems.push("Write a subject.");
  if (!content.parts.some((part) => part.kind !== "line"))
    problems.push("Add some content.");
  for (const part of content.parts) {
    if (part.kind === "heading" && !part.text.trim())
      problems.push("A heading is empty.");
    if (part.kind === "text" && !part.text.trim())
      problems.push("A text is empty.");
    if (part.kind === "image" && !safeUrl(part.url, ["https:"]))
      problems.push("An image needs an address that starts with https://.");
    if (part.kind === "button" && !part.label.trim())
      problems.push("A button has no text.");
    if (part.kind === "button" && !safeUrl(part.url))
      problems.push("A button needs a link that starts with https://.");
  }
  return [...new Set(problems)];
}
