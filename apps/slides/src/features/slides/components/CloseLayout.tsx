import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { built, field, match, u } from "~/features/slides/parts";

export function CloseLayout({ slide, shown }: LayoutProps<SlideOf<"close">>) {
  const decision = slide.variant === "decision";
  return (
    <div className="s-pad">
      {decision ? (
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            gap: u(120),
          }}
        >
          <div style={{ flex: 1 }}>
            <h2
              className={slide.title.length <= 60 ? "s-t1" : "s-t2"}
              {...field("title")}
              {...match("title", slide.title)}
            >
              {slide.title}
            </h2>
            {slide.body ? (
              <p
                className="s-t3 s-muted"
                style={{ marginTop: u(40), maxWidth: u(1000) }}
                {...field("body")}
              >
                {slide.body}
              </p>
            ) : null}
          </div>
          {slide.number ? (
            <div style={{ flexShrink: 0 }} {...field("number")}>
              <p
                className="s-big s-accent"
                style={{
                  fontSize: u(
                    slide.number.length <= 4
                      ? 184
                      : slide.number.length <= 7
                        ? 144
                        : 112,
                  ),
                }}
                {...match("value", slide.number)}
              >
                {slide.number}
              </p>
              {slide.numberLabel ? (
                <p className="s-t4 s-muted" style={{ marginTop: u(20) }}>
                  {slide.numberLabel}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <h2
            className="s-t2"
            style={{ maxWidth: u(1500) }}
            {...field("title")}
            {...match("title", slide.title)}
          >
            {slide.title}
          </h2>
          {slide.body ? (
            <p
              className="s-t4 s-muted"
              style={{ marginTop: u(24), maxWidth: u(1200) }}
              {...field("body")}
            >
              {slide.body}
            </p>
          ) : null}
          {slide.variant === "next" ? (
            <div
              className="s-rows"
              style={{ maxWidth: "none" }}
              {...field("steps")}
            >
              {slide.steps.map((step, at) => (
                <div
                  key={at}
                  className={built(slide, at, shown)}
                  style={{
                    display: "grid",
                    gridTemplateColumns: `1fr ${u(380)} ${u(260)}`,
                    gap: u(40),
                    alignItems: "baseline",
                  }}
                >
                  <span className="s-t3">{step.what}</span>
                  <span className="s-t4 s-muted">{step.who}</span>
                  <span
                    className="s-t4 s-strong s-num"
                    style={{ textAlign: "right" }}
                  >
                    {step.when}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <ul
              className="s-rows"
              style={{ listStyle: "none", padding: 0 }}
              {...field("points")}
            >
              {slide.points.map((point, at) => (
                <li key={at} className={built(slide, at, shown, "s-t3")}>
                  {point}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {slide.contact ? (
        <p
          className="s-foot s-rule s-t5 s-muted"
          style={{ marginTop: decision ? 0 : "auto" }}
          {...field("contact")}
        >
          {slide.contact}
        </p>
      ) : null}
    </div>
  );
}
