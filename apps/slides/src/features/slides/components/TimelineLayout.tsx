import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { cn } from "@soroi/ui";
import { built, field, match, u } from "~/features/slides/parts";

export function TimelineLayout({
  slide,
  shown,
}: LayoutProps<SlideOf<"timeline">>) {
  const roomy = slide.steps.length <= 4;
  return (
    <div className="s-pad">
      <h2
        className="s-t2"
        style={{ maxWidth: u(1500) }}
        {...field("title")}
        {...match("title", slide.title)}
      >
        {slide.title}
      </h2>
      <div
        style={{ flex: 1, display: "flex", alignItems: "center" }}
        {...field("steps")}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            display: "grid",
            gridTemplateColumns: `repeat(${slide.steps.length}, 1fr)`,
            gap: u(48),
          }}
        >
          <div className="s-track" />
          {slide.steps.map((step, at) => {
            const place =
              slide.current === 0
                ? "past"
                : at + 1 < slide.current
                  ? "past"
                  : at + 1 === slide.current
                    ? "current"
                    : "future";
            return (
              <div key={at} className={built(slide, at, shown)}>
                <div
                  className={cn(
                    "s-dot",
                    place === "current" && "is-current",
                    place === "future" && "is-future",
                  )}
                />
                <p
                  className={cn(
                    "s-t5 s-num",
                    place === "current" ? "s-accent s-strong" : "s-muted",
                  )}
                  style={{ marginTop: u(36) }}
                >
                  {step.when}
                </p>
                <p
                  className={cn(roomy ? "s-t3" : "s-t4", "s-strong")}
                  style={{ marginTop: u(10), lineHeight: 1.2 }}
                >
                  {step.label}
                </p>
                {step.detail ? (
                  <p
                    className="s-t5 s-muted"
                    style={{ marginTop: u(12), maxWidth: u(400) }}
                  >
                    {step.detail}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
