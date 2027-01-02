import type { HeroScene } from "~/features/landing/hero-script";
import { ChatWindow } from "~/features/landing/components/ChatWindow";
import { SaunaShore } from "~/features/landing/components/SaunaShore";
import { liis, SITE } from "~/features/landing/demo-inbox";
import { answer, question } from "~/features/landing/hero-script";

const nothing = () => undefined;

export function HeroSite({ scene }: { scene: HeroScene }) {
  return (
    <div className="support-theirs rounded-panel bg-surface shadow-menu flex flex-col overflow-hidden">
      <p className="text-fg-muted flex h-10 shrink-0 items-center px-4 text-sm">
        {SITE}
      </p>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <SaunaShore />
        <div className="absolute inset-x-4 top-26 bottom-4">
          <ChatWindow
            messages={[
              ...(scene.asked
                ? [{ ...question, id: "question", name: "" }]
                : []),
              ...(scene.answered
                ? [{ ...answer, id: "reply", name: liis.name }]
                : []),
            ]}
            draft={scene.asked ? "" : question.body.slice(0, scene.asking)}
            onDraft={nothing}
            onSend={nothing}
            email={null}
            onEmail={nothing}
            onSaveEmail={nothing}
          />
        </div>
      </div>
    </div>
  );
}
