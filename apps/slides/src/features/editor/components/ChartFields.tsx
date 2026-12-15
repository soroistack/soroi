import type { Slide, SlideOf } from "~/features/decks/deck";
import { CHART_TYPES } from "~/features/decks/deck";
import { FieldDraft } from "~/features/editor/components/FieldDraft";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldText } from "~/features/editor/components/FieldText";
import { chartToText, textToChart } from "~/features/editor/text-format";

const CHART_LABELS: Record<(typeof CHART_TYPES)[number], string> = {
  bar: "Bars",
  hbar: "Bars across",
  line: "Lines",
  stacked: "Stacked bars",
  slope: "Slope, before and after",
  donut: "Donut, 2 or 3 parts",
};

export function ChartFields({
  slide,
  onChange,
}: {
  slide: SlideOf<"chart">;
  onChange: (slide: Slide) => void;
}) {
  const { chart } = slide;
  const setChart = (patch: Partial<SlideOf<"chart">["chart"]>) =>
    onChange({ ...slide, chart: { ...chart, ...patch } });
  const named =
    chart.type === "line" || chart.type === "slope" || chart.type === "stacked";
  const highlights = named
    ? chart.series.map((series) => series.name)
    : chart.labels;
  return (
    <>
      <FieldText
        name="title"
        label="Title"
        value={slide.title}
        maxLength={140}
        onChange={(title) => onChange({ ...slide, title })}
      />
      <FieldSelect
        name="type"
        label="Chart"
        value={chart.type}
        options={CHART_TYPES.map((type) => ({
          value: type,
          label: CHART_LABELS[type],
        }))}
        onChange={(type) => setChart({ type })}
      />
      <FieldDraft
        name="chart"
        label="Data"
        hint="First line: | series names. Then: label | value | value."
        rows={7}
        value={{ labels: chart.labels, series: chart.series }}
        toText={chartToText}
        fromText={textToChart}
        onChange={(data) => setChart(data)}
      />
      <FieldSelect
        name="highlight"
        label="Highlight"
        value={chart.highlight}
        options={[
          { value: "", label: "Nothing" },
          ...highlights
            .filter(Boolean)
            .map((value) => ({ value, label: value })),
        ]}
        onChange={(highlight) => setChart({ highlight })}
      />
      <div className="grid grid-cols-2 gap-3">
        <FieldText
          name="prefix"
          label="Before values"
          value={chart.prefix}
          maxLength={6}
          onChange={(prefix) => setChart({ prefix })}
          placeholder="€"
        />
        <FieldText
          name="suffix"
          label="After values"
          value={chart.suffix}
          maxLength={10}
          onChange={(suffix) => setChart({ suffix })}
          placeholder="%"
        />
      </div>
      <FieldText
        name="annotation"
        label="Note at the highlight"
        value={chart.annotation}
        maxLength={120}
        onChange={(annotation) => setChart({ annotation })}
      />
      <FieldText
        name="source"
        label="Source"
        value={slide.source}
        onChange={(source) => onChange({ ...slide, source })}
      />
    </>
  );
}
