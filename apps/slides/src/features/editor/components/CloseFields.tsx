import type { Slide, SlideOf } from "~/features/decks/deck";
import { FieldDraft } from "~/features/editor/components/FieldDraft";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldText } from "~/features/editor/components/FieldText";
import {
  linesToText,
  rowsToText,
  textToLines,
  textToRows,
} from "~/features/editor/text-format";

export function CloseFields({
  slide,
  onChange,
}: {
  slide: SlideOf<"close">;
  onChange: (slide: Slide) => void;
}) {
  const set = (patch: Partial<SlideOf<"close">>) =>
    onChange({ ...slide, ...patch });
  return (
    <>
      <FieldSelect
        name="variant"
        label="Ending"
        value={slide.variant}
        options={[
          { value: "decision", label: "The decision we ask for" },
          { value: "next", label: "Next steps" },
          { value: "summary", label: "Summary" },
        ]}
        onChange={(variant) => set({ variant })}
      />
      <FieldText
        name="title"
        label="Title"
        value={slide.title}
        maxLength={140}
        onChange={(title) => set({ title })}
      />
      <FieldText
        name="body"
        label="Body"
        value={slide.body}
        rows={3}
        onChange={(body) => set({ body })}
      />
      {slide.variant === "decision" ? (
        <div className="grid grid-cols-2 gap-3">
          <FieldText
            name="number"
            label="Key number"
            value={slide.number}
            maxLength={16}
            onChange={(number) => set({ number })}
          />
          <FieldText
            name="numberLabel"
            label="Its label"
            value={slide.numberLabel}
            maxLength={80}
            onChange={(numberLabel) => set({ numberLabel })}
          />
        </div>
      ) : slide.variant === "next" ? (
        <FieldDraft
          name="steps"
          label="Steps"
          hint="what | who | when, one per line."
          rows={5}
          value={slide.steps}
          toText={(steps) =>
            rowsToText(steps.map((step) => [step.what, step.who, step.when]))
          }
          fromText={(text) =>
            textToRows(text).map(([what = "", who = "", when = ""]) => ({
              what,
              who,
              when,
            }))
          }
          onChange={(steps) => set({ steps })}
        />
      ) : (
        <FieldDraft
          name="points"
          label="Points"
          hint="One per line, at most 4."
          value={slide.points}
          toText={linesToText}
          fromText={textToLines}
          onChange={(points) => set({ points })}
        />
      )}
      <FieldText
        name="contact"
        label="Contact line"
        value={slide.contact}
        onChange={(contact) => set({ contact })}
        placeholder="Name, e-mail"
      />
    </>
  );
}
