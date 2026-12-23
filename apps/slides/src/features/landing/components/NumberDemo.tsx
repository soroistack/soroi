import type { SlideOf } from "~/features/decks/deck";
import { useState } from "react";
import { slideSchema } from "~/features/decks/deck";
import { FieldDraft } from "~/features/editor/components/FieldDraft";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldText } from "~/features/editor/components/FieldText";
import { chartToText, textToChart } from "~/features/editor/text-format";
import { demoLook, heroChart } from "~/features/landing/demo-deck";
import { SlideView } from "~/features/slides/components/SlideView";

const TYPES = [
  { value: "bar", label: "Bars" },
  { value: "hbar", label: "Bars across" },
  { value: "line", label: "Lines" },
] as const;

// The editor's own fields and a slide. Like in the app, the slide changes only while it is complete.
export function NumberDemo() {
  const [draft, setDraft] = useState(heroChart);
  const [slide, setSlide] = useState(heroChart);
  const { chart } = draft;

  function change(next: SlideOf<"chart">) {
    setDraft(next);
    if (slideSchema.safeParse(next).success) setSlide(next);
  }
  const setChart = (patch: Partial<SlideOf<"chart">["chart"]>) =>
    change({ ...draft, chart: { ...chart, ...patch } });
  const highlights = chart.type === "line" ? [] : chart.labels.filter(Boolean);

  return (
    <div className="slides-follow bg-raised rounded-control flex flex-col gap-4 p-2 sm:p-3">
      <SlideView
        slide={slide}
        look={demoLook}
        className="slides-live rounded-chip"
      />
      <div className="grid gap-4 p-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldText
            name="demo-title"
            label="Title"
            value={draft.title}
            maxLength={140}
            onChange={(title) => change({ ...draft, title })}
          />
        </div>
        <FieldDraft
          name="demo-data"
          label="Data"
          hint="label | value"
          rows={6}
          value={{ labels: chart.labels, series: chart.series }}
          toText={chartToText}
          fromText={textToChart}
          onChange={(data) =>
            change({ ...draft, chart: { ...chart, ...data }, source: "" })
          }
        />
        <div className="flex flex-col gap-4">
          <FieldSelect
            name="demo-highlight"
            label="Highlight"
            value={highlights.includes(chart.highlight) ? chart.highlight : ""}
            options={[
              { value: "", label: "Nothing" },
              ...highlights.map((value) => ({ value, label: value })),
            ]}
            onChange={(highlight) => setChart({ highlight })}
          />
          <FieldSelect
            name="demo-type"
            label="Chart"
            value={chart.type}
            options={[...TYPES]}
            onChange={(type) => setChart({ type })}
          />
          <FieldText
            name="demo-note"
            label="Note at the highlight"
            value={chart.annotation}
            maxLength={120}
            onChange={(annotation) => setChart({ annotation })}
          />
        </div>
      </div>
    </div>
  );
}
