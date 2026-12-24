import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { X } from "lucide-react";
import { ChatWindow } from "~/features/landing/components/ChatWindow";
import { SaunaNight } from "~/features/landing/components/SaunaNight";
import { SITE } from "~/features/landing/demo-inbox";
import { email, question } from "~/features/landing/hero-script";

const nothing = () => undefined;

// The page where Grete asks. It goes dim when she closes it.
export function HeroSite({ scene }: { scene: HeroScene }) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex h-full flex-col overflow-hidden">
      <p className="text-fg-muted flex h-10 shrink-0 items-center gap-3 pr-3 pl-4 text-sm">
        <span className="mr-auto">{SITE}</span>
        {scene.gone ? "Closed at 21:50" : null}
        <span
          className={cn(
            "rounded-chip grid size-6 place-items-center transition-colors duration-150",
            scene.gone && "bg-accent/15 text-accent",
          )}
        >
          <X className="size-4" />
        </span>
      </p>
      <div
        data-gone={scene.gone || undefined}
        className="support-page relative min-h-0 flex-1 overflow-hidden"
      >
        <SaunaNight />
        <div className="absolute inset-x-4 top-26 bottom-4">
          <ChatWindow
            messages={
              scene.asked ? [{ ...question, id: "question", name: "" }] : []
            }
            draft={scene.asked ? "" : question.body.slice(0, scene.asking)}
            onDraft={nothing}
            onSend={nothing}
            email={scene.addressed ? null : email.slice(0, scene.addressing)}
            onEmail={nothing}
            onSaveEmail={nothing}
          />
        </div>
      </div>
    </div>
  );
}
