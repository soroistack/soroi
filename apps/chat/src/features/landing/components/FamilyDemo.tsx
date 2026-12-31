import { DemoPersonalChat } from "~/features/landing/components/DemoPersonalChat";
import { FAMILY } from "~/features/landing/demo-messages";
import { SpaceContext } from "~/features/personal/components/space-context";

export function FamilyDemo() {
  return (
    <SpaceContext value="personal">
      <div className="chat-demo chat-family">
        <DemoPersonalChat channelId={FAMILY} />
      </div>
    </SpaceContext>
  );
}
