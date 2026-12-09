import { cssVars } from "~/features/landing/css-vars";
import {
  EXAMPLE_APPS,
  ringPositions,
} from "~/features/landing/density-example";
import { cn } from "~/ui/class-names";
import { useT } from "~/features/i18n/use-t";

const INNER = EXAMPLE_APPS.slice(0, 4);
const OUTER = EXAMPLE_APPS.slice(4);
const INNER_AT = ringPositions(INNER.length, 20);
const OUTER_AT = ringPositions(OUTER.length, -10);

// One server with ten apps in ring. Each ring turns as one layer; the dots ride along.
export function RingDiagram() {
  const t = useT();
  return (
    <div
      role="img"
      aria-label={t("landing.ringDiagram.oneSmallServerIn")}
      className="relative mx-auto aspect-square w-full max-w-[26rem]"
    >
      <div className="border-line absolute inset-[2%] rounded-full border border-dashed" />
      <div
        className="ring-spin absolute inset-[8%]"
        style={cssVars({ "--spin": "120s" })}
      >
        <div className="border-line-strong absolute inset-0 rounded-full border" />
        {OUTER.map((app, index) => (
          <span
            key={app.name}
            className={cn(
              "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
              index === 2
                ? "bg-flare shadow-[0_0_10px_var(--color-flare)]"
                : "bg-ion shadow-[0_0_8px_var(--color-ion)]",
            )}
            style={OUTER_AT[index]}
          />
        ))}
      </div>
      <div
        className="ring-spin-reverse absolute inset-[27%]"
        style={cssVars({ "--spin": "70s" })}
      >
        <div className="border-line-strong absolute inset-0 rounded-full border" />
        {INNER.map((app, index) => (
          <span
            key={app.name}
            className="bg-ion absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_8px_var(--color-ion)]"
            style={INNER_AT[index]}
          />
        ))}
      </div>
      <div className="absolute inset-[39%] grid place-items-center rounded-full border border-[color-mix(in_oklch,var(--color-ion)_45%,transparent)] bg-[radial-gradient(circle_at_35%_30%,color-mix(in_oklch,var(--color-ion)_30%,transparent),color-mix(in_oklch,var(--color-canvas)_90%,transparent)_70%)] shadow-[0_0_48px_-8px_var(--color-ion)]">
        <span className="flex flex-col items-center leading-tight">
          <span className="text-fg font-mono text-sm">CX23</span>
          <span className="text-fg-muted font-mono text-[0.6875rem]">4 GB</span>
        </span>
      </div>
    </div>
  );
}
