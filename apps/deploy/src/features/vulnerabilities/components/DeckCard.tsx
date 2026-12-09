import type { MotionValue } from "motion/react";
import type { CardFix } from "~/features/patching/patching";
import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { motion, useMotionValue, useTransform } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { CardFixLine } from "~/features/patching/components/CardFixLine";
import { toneLabel } from "~/features/vulnerabilities/vulnerabilities";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";

interface DeckCardProps {
  patch: PatchView;
  index: number;
  // The deck's scroll position in cards. Null shows a still card (reduced motion).
  position: MotionValue<number> | null;
  // What it means for the workspace's servers and apps.
  fix: CardFix | undefined;
  onOpen: (id: string) => void;
}

const TONE = {
  malware: {
    text: "text-danger",
    border: "border-danger/45",
    wash: "from-danger/25",
  },
  exploited: {
    text: "text-danger",
    border: "border-danger/45",
    wash: "from-danger/25",
  },
  critical: {
    text: "text-flare",
    border: "border-flare/45",
    wash: "from-flare/20",
  },
} as const;

// k < 0: the card waits in the stack, smaller and further back for each card in front. Only two peek out.
// k > 0: it tips back and flies up past the top of the screen, solid until it is mostly gone.
const depth = (k: number) => Math.min(-k, 4);
const fling = (k: number) => Math.min(k, 1.2);

function useDeckMotion(position: MotionValue<number> | null, index: number) {
  // Without a deck (reduced motion) every card sits at the front: all transforms are identity.
  const front = useMotionValue(index);
  const source = position ?? front;
  const at =
    <T,>(waiting: (d: number) => T, flung: (e: number) => T) =>
    (p: number) => {
      const k = p - index;
      return k <= 0 ? waiting(depth(k)) : flung(fling(k));
    };
  return {
    y: useTransform(
      source,
      at(
        (d) => `${-d * 34}px`,
        (e) => `${-e * 115}vh`,
      ),
    ),
    x: useTransform(
      source,
      at(
        () => "0vw",
        (e) => `${e * 6}vw`,
      ),
    ),
    z: useTransform(
      source,
      at(
        (d) => -d * 140,
        (e) => e * 260,
      ),
    ),
    rotateX: useTransform(
      source,
      at(
        (d) => d * 4,
        (e) => -e * 58,
      ),
    ),
    rotateZ: useTransform(
      source,
      at(
        () => 0,
        (e) => -e * 8,
      ),
    ),
    opacity: useTransform(
      source,
      at(
        (d) => (d > 2.2 ? 0 : 1),
        (e) => Math.max(0, 1 - Math.max(0, e - 0.6) * 2.5),
      ),
    ),
    // Cards in the stack darken behind a shade instead of fading, so none shows through the one in front.
    shade: useTransform(
      source,
      at(
        (d) => Math.min(0.75, d * 0.3),
        () => 0,
      ),
    ),
    pointerEvents: useTransform(
      source,
      at(
        (d) => (d < 0.5 ? "auto" : "none"),
        (e) => (e < 0.5 ? "auto" : "none"),
      ),
    ),
  };
}

export function DeckCard({
  patch,
  index,
  position,
  fix,
  onOpen,
}: DeckCardProps) {
  const format = useFormat();
  const t = useT();
  const m = useDeckMotion(position, index);
  const tone = TONE[patch.tone];
  const date = (label: string, value: string | undefined, fallback: string) => (
    <span className="flex flex-col gap-0.5">
      <span className="text-fg-subtle font-mono text-xs">{label}</span>
      <span className="text-fg font-mono text-sm tabular-nums sm:text-base">
        {value ? format.date(value) : fallback}
      </span>
    </span>
  );

  return (
    <motion.button
      type="button"
      onClick={() => onOpen(patch.id)}
      style={{
        y: m.y,
        x: m.x,
        z: m.z,
        rotateX: m.rotateX,
        rotateZ: m.rotateZ,
        opacity: m.opacity,
        pointerEvents: m.pointerEvents,
        zIndex: 100 - index,
      }}
      className={cn(
        "glass rounded-panel group focus-visible:outline-ion relative flex w-full cursor-pointer flex-col gap-3 overflow-hidden border bg-linear-to-br to-transparent to-60% p-6 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-4 sm:gap-4 sm:p-10",
        tone.border,
        tone.wash,
        position &&
          "absolute h-[min(66svh,36rem)] w-[min(100%,62rem)] origin-[50%_120%]",
      )}
    >
      {patch.isNew ? (
        <span
          aria-hidden
          className="border-ion rounded-panel pointer-events-none absolute inset-0 animate-pulse border-2 motion-reduce:animate-none"
        />
      ) : null}
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          {patch.isNew ? (
            <Badge tone="ion">{t("vulnerabilities.deckCard.new")}</Badge>
          ) : null}
          <span className={cn("text-sm font-medium", tone.text)}>
            {toneLabel(patch.tone)}
          </span>
        </span>
        <span className="text-fg-subtle font-mono text-xs">
          {patch.id}
          {patch.cveCount > 1 ? ` and ${patch.cveCount - 1} more` : ""}
        </span>
      </span>
      <span className="font-display text-fg text-[clamp(3rem,10vw,7.5rem)] leading-[0.9] font-medium tracking-tight">
        {patch.watch}
      </span>
      <span className="text-fg max-w-[34ch] text-lg leading-snug font-medium sm:text-xl">
        {patch.title}
      </span>
      {fix ? <CardFixLine fix={fix} /> : null}
      <span className="border-line mt-auto grid grid-cols-2 gap-x-8 gap-y-3 border-t pt-4 sm:grid-cols-3 sm:justify-start">
        {date(
          "Reported",
          patch.reportedAt,
          t("vulnerabilities.deckCard.notStated"),
        )}
        {date(
          t("vulnerabilities.deckCard.madePublic"),
          patch.publishedAt,
          t("vulnerabilities.deckCard.notStated"),
        )}
        {date(
          t("vulnerabilities.deckCard.fixReleased"),
          patch.fixReleasedAt,
          patch.fix
            ? t("vulnerabilities.deckCard.notTaggedYet")
            : t("vulnerabilities.deckCard.noFixYet"),
        )}
      </span>
      <span className="flex flex-wrap items-end justify-between gap-3">
        <span className="text-fg text-sm font-medium sm:text-base">
          {patch.fix
            ? t("vulnerabilities.fixedIn", { version: patch.fix })
            : t("vulnerabilities.deckCard.noFixedVersionYet")}
          {patch.replacesOlder
            ? t("vulnerabilities.deckCard.replaces", {
                count: patch.replacesOlder,
              })
            : ""}
        </span>
        <span className="border-line-strong bg-raised text-fg rounded-control group-hover:border-ion/50 inline-flex h-10 items-center border px-4 text-sm font-medium transition-colors">
          {t("vulnerabilities.deckCard.showTheFix")}
        </span>
      </span>
      <motion.span
        aria-hidden
        style={{ opacity: m.shade }}
        className="bg-canvas rounded-panel pointer-events-none absolute inset-0"
      />
    </motion.button>
  );
}
