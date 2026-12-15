import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { field, match, u } from "~/features/slides/parts";

export function SectionLayout({ slide }: LayoutProps<SlideOf<"section">>) {
  return (
    <div className="s-pad s-center">
      <h2
        className="s-t1"
        style={{ maxWidth: u(1400) }}
        {...field("title")}
        {...match("title", slide.title)}
      >
        {slide.title}
      </h2>
      {slide.subtitle ? (
        <p
          className="s-t3 s-muted"
          style={{ marginTop: u(28), maxWidth: u(1200) }}
          {...field("subtitle")}
        >
          {slide.subtitle}
        </p>
      ) : null}
    </div>
  );
}
