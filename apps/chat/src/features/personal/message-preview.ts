import { gifOf } from "~/features/gifs/gif-message";
import { messagePlainText } from "~/features/messages/message-text";

/** One line of a message, for the list of chats and for quotes. */
export function messagePreview(
  message: { body: string; fileName: string | null },
  nameOf: (userId: string) => string,
) {
  if (gifOf(message.body)) return "GIF";
  if (!message.body) return message.fileName ?? "";
  return messagePlainText(message.body, nameOf).replace(/\s+/g, " ").trim();
}
