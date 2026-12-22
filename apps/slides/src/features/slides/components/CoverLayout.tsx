import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { field, match, u } from "~/features/slides/parts";

export function CoverLayout({ slide }: LayoutProps<SlideOf<"cover">>) {
  return (
    <div className="s-pad">
      <div style={{ flex: 1.2 }} />
      <h1
        className="s-t1"
        style={{ maxWidth: u(1500) }}
        {...field("title")}
        {...match("title", slide.title)}
      >
        {slide.title}
      </h1>
      {slide.subtitle ? (
        <p
          className="s-t3 s-muted"
          style={{ marginTop: u(32), maxWidth: u(1300) }}
          {...field("subtitle")}
        >
          {slide.subtitle}
        </p>
      ) : null}
      <div style={{ flex: 1 }} />
      {slide.byline || slide.date ? (
        <div className="s-foot s-rule s-t5">
          <span className="s-strong" {...field("byline")}>
            {slide.byline}
          </span>
          <span className="s-muted s-num" {...field("date")}>
            {slide.date}
          </span>
        </div>
      ) : null}
    </div>
  );
}
