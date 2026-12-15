import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { built, field, match, u } from "~/features/slides/parts";

export function CompareLayout({
  slide,
  shown,
}: LayoutProps<SlideOf<"compare">>) {
  const sides = [
    { name: "left" as const, side: slide.left },
    { name: "right" as const, side: slide.right },
  ];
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
      <div className="s-cols" style={{ marginTop: u(72), alignItems: "start" }}>
        {sides.map(({ name, side }, at) => {
          const lit = slide.highlight === name;
          const dim = slide.highlight !== "none" && !lit;
          return (
            <div
              key={name}
              className={built(slide, at, shown)}
              {...field(name)}
            >
              <p
                className={lit ? "s-t4 s-strong s-accent" : "s-t4 s-strong"}
                style={{
                  paddingBottom: u(20),
                  borderBottom: `${u(4)} solid ${lit ? "var(--s-accent)" : "var(--s-ink)"}`,
                }}
                {...match("label", side.label)}
              >
                {side.label}
              </p>
              {side.body ? (
                <p
                  className={dim ? "s-t3 s-muted" : "s-t3"}
                  style={{ marginTop: u(32) }}
                >
                  {side.body}
                </p>
              ) : null}
              {side.points.length > 0 ? (
                <ul
                  className={dim ? "s-rows s-muted" : "s-rows"}
                  style={{ listStyle: "none", padding: 0, marginTop: u(8) }}
                >
                  {side.points.map((point, index) => (
                    <li
                      key={index}
                      className="s-t4"
                      style={index === 0 ? { borderTop: 0 } : undefined}
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
