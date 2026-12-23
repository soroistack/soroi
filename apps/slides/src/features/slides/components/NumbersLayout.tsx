import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { built, field, match, u } from "~/features/slides/parts";

const VALUE_SIZE = [240, 240, 184, 144, 120];

export function NumbersLayout({
  slide,
  shown,
}: LayoutProps<SlideOf<"numbers">>) {
  const size = VALUE_SIZE[slide.items.length] ?? 120;
  return (
    <div className="s-pad">
      {slide.title ? (
        <h2
          className="s-t2"
          style={{ maxWidth: u(1500) }}
          {...field("title")}
          {...match("title", slide.title)}
        >
          {slide.title}
        </h2>
      ) : null}
      <div
        className="s-cols"
        style={{ flex: 1, alignItems: "center" }}
        {...field("items")}
      >
        {slide.items.map((item, at) => (
          <div
            key={at}
            className={built(slide, at, shown)}
            style={{
              borderTop: `${u(2)} solid var(--s-line)`,
              paddingTop: u(40),
            }}
          >
            <p
              className="s-big"
              style={{ fontSize: u(size) }}
              {...match("value", item.value)}
            >
              {item.value}
            </p>
            <p
              className="s-t4 s-muted"
              style={{ marginTop: u(24), maxWidth: u(520) }}
            >
              {item.label}
            </p>
            {item.change ? (
              <p
                className="s-t5 s-accent s-strong s-num"
                style={{ marginTop: u(14) }}
              >
                {item.change}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
