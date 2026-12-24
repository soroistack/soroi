import type { HeroScene } from "~/features/landing/hero-script";
import { FrameItem } from "~/features/issues/components/FrameItem";
import { StatusBadge } from "~/features/issues/components/StatusBadge";
import { exception, issue, PROJECT } from "~/features/landing/demo-bakery";

const own = exception.frames.filter((frame) => frame.inApp);

export function HeroIssue({ scene }: { scene: HeroScene }) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-4 overflow-hidden pt-5">
      <div className="flex flex-col gap-2 px-5">
        <div className="text-caption flex items-center gap-3">
          <StatusBadge status={scene.fixed ? "resolved" : "new"} />
          <span className="text-fg-muted">{PROJECT}</span>
          <span className="ml-auto">
            <span className="font-mono tabular-nums">{scene.events || 1}</span>{" "}
            <span className="text-fg-muted">
              {scene.events > 1 ? "events" : "event"}
            </span>
          </span>
        </div>
        <p className="font-display text-xl font-medium tracking-tight">
          {issue.title}
        </p>
        <p className="text-fg-muted font-mono text-sm">{issue.subtitle}</p>
      </div>
      <div>
        {own.map((frame, index) => (
          <FrameItem
            key={frame.function}
            frame={frame}
            defaultOpen={index === 0}
          />
        ))}
      </div>
    </div>
  );
}
