import type { ConversationView } from "~/features/conversations/server/service";

export function customerName(conversation: ConversationView) {
  return (
    conversation.customerName ||
    conversation.customerEmail ||
    conversation.customerHandle ||
    (conversation.replyWindow ? "Customer" : "Visitor")
  );
}
