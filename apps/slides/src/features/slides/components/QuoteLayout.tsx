import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { field, match, u } from "~/features/slides/parts";

export function QuoteLayout({ slide }: LayoutProps<SlideOf<"quote">>) {
  const text = slide.quote.replace(/^["“”]+|["“”]+$/g, "");
  return (
    <div className="s-pad s-center" style={{ paddingLeft: u(40) }}>
      <blockquote
        className={text.length > 160 ? "s-t3" : "s-t2"}
        style={{
          position: "relative",
          maxWidth: u(1440),
          fontWeight: 500,
          lineHeight: 1.25,
        }}
        {...field("quote")}
        {...match("title", slide.quote)}
      >
        <span className="s-quote-mark" aria-hidden>
          “
        </span>
        {text}”
      </blockquote>
      {slide.name ? (
        <p
          className="s-t4 s-strong"
          style={{ marginTop: u(56) }}
          {...field("name")}
        >
          {slide.name}
        </p>
      ) : null}
      {slide.role ? (
        <p
          className="s-t5 s-muted"
          style={{ marginTop: u(6) }}
          {...field("role")}
        >
          {slide.role}
        </p>
      ) : null}
    </div>
  );
}
