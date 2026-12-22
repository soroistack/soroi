import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { BarChart } from "~/features/slides/components/charts/BarChart";
import { DonutChart } from "~/features/slides/components/charts/DonutChart";
import { HBarChart } from "~/features/slides/components/charts/HBarChart";
import { LineChart } from "~/features/slides/components/charts/LineChart";
import { field, match, u } from "~/features/slides/parts";

export function ChartLayout({ slide, shown }: LayoutProps<SlideOf<"chart">>) {
  const { chart } = slide;
  // Builds show line and stacked series one per click.
  const visible = slide.build ? shown : Infinity;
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
        style={{ flex: 1, minHeight: 0, marginTop: u(64) }}
        {...field("chart")}
      >
        {chart.type === "bar" || chart.type === "stacked" ? (
          <BarChart chart={chart} visible={visible} />
        ) : chart.type === "hbar" ? (
          <HBarChart chart={chart} />
        ) : chart.type === "donut" ? (
          <DonutChart chart={chart} />
        ) : (
          <LineChart chart={chart} visible={visible} />
        )}
      </div>
      {slide.source ? (
        <p
          className="s-t5 s-faint"
          style={{ marginTop: u(24) }}
          {...field("source")}
        >
          {slide.source}
        </p>
      ) : null}
    </div>
  );
}
