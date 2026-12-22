import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { field, match, u } from "~/features/slides/parts";

export function ImageLayout({ slide }: LayoutProps<SlideOf<"image">>) {
  const words = slide.title || slide.caption;
  const area = words
    ? { left: 0, top: 0, width: "100%", height: u(780) }
    : { inset: 0, width: "100%", height: "100%" };
  return (
    <>
      {slide.src ? (
        <img
          src={slide.src}
          alt={slide.caption || slide.title}
          className="s-image"
          style={{ ...area, objectFit: slide.fit }}
          {...field("src")}
        />
      ) : (
        <div className="s-image-empty" style={area} {...field("src")}>
          Add a picture
        </div>
      )}
      {words ? (
        <div
          style={{
            position: "absolute",
            left: u(120),
            right: u(120),
            top: u(830),
          }}
        >
          {slide.title ? (
            <h2
              className="s-t2"
              {...field("title")}
              {...match("title", slide.title)}
            >
              {slide.title}
            </h2>
          ) : null}
          {slide.caption ? (
            <p
              className="s-t5 s-muted"
              style={{ marginTop: u(14) }}
              {...field("caption")}
            >
              {slide.caption}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
