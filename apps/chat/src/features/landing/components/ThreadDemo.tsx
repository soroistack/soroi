import { ThreadPanel } from "~/features/channels/components/ThreadPanel";
import { KITCHEN, QUESTION } from "~/features/landing/demo-messages";

// The thread of the hero, now with a field that works.
export function ThreadDemo() {
  return (
    <div className="chat-demo chat-thread">
      <ThreadPanel
        channelId={KITCHEN}
        rootId={QUESTION}
        canWrite
        joined={false}
        readUpTo={null}
      />
    </div>
  );
}
