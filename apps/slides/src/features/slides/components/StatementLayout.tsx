import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { field, match, u } from "~/features/slides/parts";

export function StatementLayout({ slide }: LayoutProps<SlideOf<"statement">>) {
  return (
    <div className="s-pad s-center">
      <p
        className={slide.text.length <= 70 ? "s-t1" : "s-t2"}
        style={{ maxWidth: u(1500) }}
        {...field("text")}
        {...match("title", slide.text)}
      >
        {slide.text}
      </p>
      {slide.note ? (
        <p
          className="s-t5 s-muted"
          style={{ marginTop: u(48) }}
          {...field("note")}
        >
          {slide.note}
        </p>
      ) : null}
    </div>
  );
}
