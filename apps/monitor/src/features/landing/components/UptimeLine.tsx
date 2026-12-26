import type { CSSProperties } from "react";
import type { HeroScene } from "~/features/landing/hero-script";
import { onTheDay } from "~/features/landing/demo-bakery";
import { duration } from "~/features/time/format";

const UP_CHECKS = 4;
// How far the low part has run: to the issue, just past the status page, and to its end.
const DOWN = [0, 0.34, 0.78, 1];
const DOWN_FOR = duration(onTheDay("14:02", "UTC"), onTheDay("14:21", "UTC"));

// The uptime of the order page as one line. It falls where the thread from the title lands,
// and the issue and the status page hang from its low part.
export function UptimeLine({ scene }: { scene: HeroScene }) {
  return (
    <div
      className="mon-line text-caption tabular-nums"
      data-fell={scene.fell || undefined}
      data-back={scene.back || undefined}
      style={
        {
          "--up": scene.up / UP_CHECKS,
          "--down": DOWN[scene.down],
        } as CSSProperties
      }
    >
      <span className="mon-up" />
      {Array.from({ length: UP_CHECKS }, (_, index) => (
        <span
          key={index}
          className="mon-check"
          data-on={index < scene.up || undefined}
          style={{ "--at": index / UP_CHECKS } as CSSProperties}
        />
      ))}
      <svg aria-hidden viewBox="0 0 64 90" className="mon-fall mon-wide">
        <path pathLength={1} d="M0 1C36 1 28 89 64 89" />
      </svg>
      <svg aria-hidden viewBox="0 0 32 32" className="mon-fall mon-narrow">
        <path pathLength={1} d="M0 1C18 1 31 14 31 32" />
      </svg>
      <span className="mon-down" />
      <svg aria-hidden viewBox="0 0 64 90" className="mon-rise mon-wide">
        <path pathLength={1} d="M0 89C36 89 28 1 64 1" />
      </svg>
      <span className="mon-tail" />
      <span className="mon-broke" />
      <span
        data-link="issue"
        data-exit="down"
        data-on={scene.down > 0 || undefined}
        className="mon-hang mon-hang-issue"
      />
      <span
        data-link="page"
        data-exit="down"
        data-on={scene.down > 1 || undefined}
        className="mon-hang mon-hang-page"
      />
      <span className="mon-note text-fg-muted">
        {scene.back ? `Down for ${DOWN_FOR}` : "Down since 14:02"}
      </span>
      <span data-sheet="hub" className="mon-hub" />
    </div>
  );
}
