import type { HeroField, HeroScene } from "~/features/landing/hero-script";
import { Button } from "@soroi/ui";
import { Play } from "lucide-react";
import { SaveStatus } from "~/features/decks/components/SaveStatus";
import { FieldDraft } from "~/features/editor/components/FieldDraft";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldText } from "~/features/editor/components/FieldText";

const now = new Date(0);
const same = (text: string) => text;
const nothing = () => undefined;

// The fields of the slide, as the editor shows them.
export function HeroFields({ scene }: { scene: HeroScene }) {
  const { slide, data, field } = scene;
  const active = (name: HeroField) => ({
    "data-field-of": name,
    "data-active": field === name || undefined,
    className: "slides-field",
  });
  return (
    <div className="slides-fields bg-surface rounded-panel shadow-menu flex flex-col gap-4 p-5">
      <div {...active("title")}>
        <FieldText
          name="hero-title"
          label="Title"
          value={slide.title}
          onChange={nothing}
        />
      </div>
      <div {...active("data")}>
        <FieldDraft
          name="hero-data"
          label="Data"
          hint="label | value"
          rows={6}
          value={data}
          toText={same}
          fromText={same}
          onChange={nothing}
        />
      </div>
      <div {...active("highlight")}>
        <FieldSelect
          name="hero-highlight"
          label="Highlight"
          value={slide.chart.highlight}
          options={[
            { value: "", label: "Nothing" },
            ...slide.chart.labels
              .filter(Boolean)
              .map((value) => ({ value, label: value })),
          ]}
          onChange={nothing}
        />
      </div>
      <div {...active("note")}>
        <FieldText
          name="hero-note"
          label="Note at the highlight"
          value={slide.chart.annotation}
          onChange={nothing}
        />
      </div>
      <div className="flex items-center justify-between pt-1">
        <SaveStatus
          state={scene.saving ? "saving" : "saved"}
          updatedAt={now}
          now={now}
        />
        <div {...active("present")}>
          <Button variant="primary" size="sm">
            <Play />
            Present
          </Button>
        </div>
      </div>
    </div>
  );
}
