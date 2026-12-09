import type { CardFix } from "~/features/patching/patching";
import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { useRef } from "react";
import { useReducedMotion, useScroll, useTransform } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { DeckCard } from "~/features/vulnerabilities/components/DeckCard";
import { DeckProgress } from "~/features/vulnerabilities/components/DeckProgress";

interface PatchDeckProps {
  patches: PatchView[];
  fixes: Record<string, CardFix>;
  onOpen: (id: string) => void;
}

// A stack of cards, one per patch. Each screen of scrolling flings the top card away and the next one
// rises to the front. The section is one screen tall per card; the stack sticks below the top bar.
export function PatchDeck({ patches, fixes, onOpen }: PatchDeckProps) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  // 0 with the first card in front, patches.length - 1 with the last.
  const position = useTransform(
    scrollYProgress,
    (v) => v * Math.max(0, patches.length - 1),
  );

  if (reduce)
    return (
      <div className="isolate flex flex-col gap-4">
        {patches.map((patch, index) => (
          <DeckCard
            key={patch.id}
            patch={patch}
            index={index}
            position={null}
            fix={fixes[patch.id]}
            onOpen={onOpen}
          />
        ))}
      </div>
    );

  return (
    <section
      ref={ref}
      aria-label={t("vulnerabilities.patchDeck.criticalPatches")}
      className="relative -mt-4"
      style={{ height: `calc(${patches.length} * (100svh - 3.5rem))` }}
    >
      <div className="sticky top-14 grid h-[calc(100svh-3.5rem)] place-items-center overflow-hidden px-1 [perspective:1400px]">
        {patches.map((patch, index) => (
          <DeckCard
            key={patch.id}
            patch={patch}
            index={index}
            position={position}
            fix={fixes[patch.id]}
            onOpen={onOpen}
          />
        ))}
        <DeckProgress position={position} total={patches.length} />
      </div>
    </section>
  );
}
