import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { FileCode } from "lucide-react";
import { TypedCode } from "~/features/landing/components/TypedCode";
import { heroCalls, heroSetup } from "~/features/landing/hero-script";

// The code of the online shop. Each call sends one e-mail.
export function HeroCode({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="hub"
      className="rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <p className="text-fg-muted bg-raised/50 flex h-14 items-center gap-3 px-4 text-sm sm:px-6">
        <FileCode className="size-4 shrink-0" />
        shop.ts
      </p>
      <div className="flex flex-col gap-6 px-4 py-6 font-mono text-xs leading-6 sm:px-6 sm:text-sm sm:leading-7">
        <TypedCode code={heroSetup} />
        {heroCalls.map(({ id, code }, index) => (
          <div key={id} data-from={id} className="relative">
            <TypedCode code={code} typed={scene.typed[index]} />
            <span
              className={cn(
                "text-add absolute right-0 bottom-0 transition-opacity duration-150",
                !scene.accepted[index] && "opacity-0",
              )}
            >
              200 OK
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
