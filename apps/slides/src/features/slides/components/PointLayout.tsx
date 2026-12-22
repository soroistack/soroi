import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { built, field, match, u } from "~/features/slides/parts";

export function PointLayout({ slide, shown }: LayoutProps<SlideOf<"point">>) {
  const image = slide.image;
  return (
    <>
      <div className="s-pad" style={image ? { right: u(1000) } : undefined}>
        <h2
          className="s-t2"
          style={{ maxWidth: u(1500) }}
          {...field("title")}
          {...match("title", slide.title)}
        >
          {slide.title}
        </h2>
        {slide.body ? (
          <p className="s-t3 s-body s-muted" {...field("body")}>
            {slide.body}
          </p>
        ) : null}
        {slide.bullets.length > 0 ? (
          <ul
            className="s-rows"
            style={{ listStyle: "none", padding: 0 }}
            {...field("bullets")}
          >
            {slide.bullets.map((item, at) => (
              <li key={at} className={built(slide, at, shown, "s-t3")}>
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {image ? (
        <img
          src={image}
          alt=""
          className="s-image"
          style={{
            left: u(1040),
            top: 0,
            right: 0,
            bottom: 0,
            width: u(880),
            height: "100%",
          }}
          {...field("image")}
        />
      ) : null}
    </>
  );
}
