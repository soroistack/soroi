import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { FileCode } from "lucide-react";
import { TypedText } from "~/features/landing/components/TypedText";
import { heroPrompt, heroRoute } from "~/features/landing/hero-script";

// The code of the API, and under it the agent of the person who changes it.
export function HeroCode({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="hub"
      className="rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <p className="text-fg-muted flex h-12 items-center gap-3 px-4 text-sm sm:px-6">
        <FileCode className="size-4 shrink-0" />
        src/routes/bookings.ts
      </p>
      <pre className="text-fg-muted px-4 pb-6 font-mono text-xs leading-6 wrap-anywhere whitespace-pre-wrap sm:px-6">
        {heroRoute.before}
        {"\n"}
        <span
          data-link="docs"
          className={cn(
            "text-add -mx-2 block px-2 transition-colors duration-300",
            scene.typed > 0 && "bg-add/10",
          )}
        >
          <TypedText text={heroRoute.added} typed={scene.typed} />
        </span>
        {heroRoute.after}
      </pre>
      <div className="bg-raised flex flex-col gap-2 px-4 py-5 text-sm sm:px-6">
        <p className="font-medium">
          <TypedText text={heroPrompt} typed={scene.asked} />
        </p>
        <p
          className={cn(
            "text-fg-muted transition-opacity duration-300",
            !scene.saved && "opacity-0",
          )}
        >
          Your agent saved{" "}
          <span className="text-fg font-mono text-xs">POST /bookings</span>
        </p>
      </div>
    </div>
  );
}
