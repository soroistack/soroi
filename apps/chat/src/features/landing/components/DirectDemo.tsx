import { ChatPane } from "~/features/landing/components/ChatPane";
import { InWorkspace } from "~/features/landing/components/InWorkspace";
import { useDemo } from "~/features/landing/demo-context";
import { family } from "~/features/landing/demo-messages";

export function DirectDemo() {
  const demo = useDemo();
  return (
    <div className="chat-demo chat-direct">
      <InWorkspace backend={demo.family}>
        <ChatPane workspace={family} directOnly />
      </InWorkspace>
    </div>
  );
}
