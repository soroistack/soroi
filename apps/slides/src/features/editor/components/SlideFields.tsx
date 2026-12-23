import type { Slide } from "~/features/decks/deck";
import { ChartFields } from "~/features/editor/components/ChartFields";
import { CloseFields } from "~/features/editor/components/CloseFields";
import { FieldDraft } from "~/features/editor/components/FieldDraft";
import { FieldImage } from "~/features/editor/components/FieldImage";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldText } from "~/features/editor/components/FieldText";
import {
  linesToText,
  rowsToText,
  textToLines,
  textToRows,
} from "~/features/editor/text-format";

const LINES_HINT = "One per line.";

/** The fields of one slide kind. */
export function SlideFields({
  deckId,
  slide,
  onChange,
}: {
  deckId: string;
  slide: Slide;
  onChange: (slide: Slide) => void;
}) {
  const set = <S extends Slide>(current: S, patch: Partial<S>) =>
    onChange({ ...current, ...patch });
  const title = (current: Slide & { title: string }, label = "Title") => (
    <FieldText
      name="title"
      label={label}
      value={current.title}
      onChange={(value) => set(current, { title: value })}
      maxLength={140}
    />
  );

  switch (slide.kind) {
    case "cover":
      return (
        <>
          {title(slide)}
          <FieldText
            name="subtitle"
            label="Subtitle"
            value={slide.subtitle}
            onChange={(subtitle) => set(slide, { subtitle })}
          />
          <FieldText
            name="byline"
            label="Byline"
            value={slide.byline}
            onChange={(byline) => set(slide, { byline })}
            placeholder="Name, team"
          />
          <FieldText
            name="date"
            label="Date"
            value={slide.date}
            onChange={(date) => set(slide, { date })}
          />
        </>
      );
    case "section":
      return (
        <>
          {title(slide)}
          <FieldText
            name="subtitle"
            label="Subtitle"
            value={slide.subtitle}
            onChange={(subtitle) => set(slide, { subtitle })}
          />
        </>
      );
    case "statement":
      return (
        <>
          <FieldText
            name="text"
            label="Statement"
            value={slide.text}
            rows={3}
            maxLength={300}
            onChange={(text) => set(slide, { text })}
          />
          <FieldText
            name="note"
            label="Small line"
            value={slide.note}
            onChange={(note) => set(slide, { note })}
            placeholder="A source or context"
          />
        </>
      );
    case "point":
      return (
        <>
          {title(slide)}
          <FieldText
            name="body"
            label="Body"
            value={slide.body}
            rows={4}
            maxLength={600}
            onChange={(body) => set(slide, { body })}
          />
          <FieldDraft
            name="bullets"
            label="Bullets"
            hint="One per line, at most 4."
            value={slide.bullets}
            toText={linesToText}
            fromText={textToLines}
            onChange={(bullets) => set(slide, { bullets })}
          />
          <FieldImage
            deckId={deckId}
            name="image"
            label="Picture on the right"
            value={slide.image ?? ""}
            onChange={(image) => set(slide, { image: image || undefined })}
          />
        </>
      );
    case "numbers":
      return (
        <>
          {title(slide, "Title (optional)")}
          <FieldDraft
            name="items"
            label="Numbers"
            hint="value | label | change, one per line, at most 3."
            value={slide.items}
            toText={(items) =>
              rowsToText(
                items.map((item) =>
                  [item.value, item.label, item.change].filter(
                    (cell, at) => at < 2 || cell,
                  ),
                ),
              )
            }
            fromText={(text) =>
              textToRows(text).map(([value = "", label = "", change = ""]) => ({
                value,
                label,
                change,
              }))
            }
            onChange={(items) => set(slide, { items })}
          />
        </>
      );
    case "chart":
      return <ChartFields slide={slide} onChange={onChange} />;
    case "compare":
      return (
        <>
          {title(slide)}
          {(["left", "right"] as const).map((name) => (
            <div key={name} className="flex flex-col gap-3">
              <FieldText
                name={name}
                label={name === "left" ? "Left side" : "Right side"}
                value={slide[name].label}
                onChange={(label) =>
                  set(slide, { [name]: { ...slide[name], label } })
                }
              />
              <FieldDraft
                name={`${name}-points`}
                label="Points"
                hint={LINES_HINT}
                rows={3}
                value={slide[name].points}
                toText={linesToText}
                fromText={textToLines}
                onChange={(points) =>
                  set(slide, { [name]: { ...slide[name], points } })
                }
              />
            </div>
          ))}
          <FieldSelect
            name="highlight"
            label="Recommend"
            value={slide.highlight}
            options={[
              { value: "none", label: "Neither" },
              { value: "left", label: slide.left.label || "Left" },
              { value: "right", label: slide.right.label || "Right" },
            ]}
            onChange={(highlight) => set(slide, { highlight })}
          />
        </>
      );
    case "table":
      return (
        <>
          {title(slide)}
          <FieldDraft
            name="table"
            label="Table"
            hint="Cells split by |. The first line is the header."
            rows={7}
            value={{ columns: slide.columns, rows: slide.rows }}
            toText={(table) => rowsToText([table.columns, ...table.rows])}
            fromText={(text) => {
              const [columns = [], ...rows] = textToRows(text);
              return { columns, rows };
            }}
            onChange={(table) => set(slide, table)}
          />
          <FieldSelect
            name="highlightRow"
            label="Highlight row"
            value={slide.highlightRow}
            options={[
              { value: 0, label: "None" },
              ...slide.rows.map((row, at) => ({
                value: at + 1,
                label: row[0] || `Row ${at + 1}`,
              })),
            ]}
            onChange={(highlightRow) => set(slide, { highlightRow })}
          />
          <FieldText
            name="source"
            label="Source"
            value={slide.source}
            onChange={(source) => set(slide, { source })}
          />
        </>
      );
    case "timeline":
      return (
        <>
          {title(slide)}
          <FieldDraft
            name="steps"
            label="Steps"
            hint="when | label | detail, one per line."
            rows={6}
            value={slide.steps}
            toText={(steps) =>
              rowsToText(
                steps.map((step) =>
                  [step.when, step.label, step.detail].filter(
                    (cell, at) => at < 2 || cell,
                  ),
                ),
              )
            }
            fromText={(text) =>
              textToRows(text).map(([when = "", label = "", detail = ""]) => ({
                when,
                label,
                detail,
              }))
            }
            onChange={(steps) => set(slide, { steps })}
          />
          <FieldSelect
            name="current"
            label="We are at"
            value={slide.current}
            options={[
              { value: 0, label: "No step" },
              ...slide.steps.map((step, at) => ({
                value: at + 1,
                label: step.label || step.when,
              })),
            ]}
            onChange={(current) => set(slide, { current })}
          />
        </>
      );
    case "quote":
      return (
        <>
          <FieldText
            name="quote"
            label="Quote"
            value={slide.quote}
            rows={4}
            onChange={(quote) => set(slide, { quote })}
          />
          <FieldText
            name="name"
            label="Name"
            value={slide.name}
            onChange={(name) => set(slide, { name })}
          />
          <FieldText
            name="role"
            label="Role"
            value={slide.role}
            onChange={(role) => set(slide, { role })}
          />
        </>
      );
    case "image":
      return (
        <>
          <FieldImage
            deckId={deckId}
            name="src"
            label="Picture"
            value={slide.src}
            onChange={(src) => set(slide, { src })}
          />
          {title(slide, "Title (optional)")}
          <FieldText
            name="caption"
            label="Caption"
            value={slide.caption}
            onChange={(caption) => set(slide, { caption })}
          />
          <FieldSelect
            name="fit"
            label="Fit"
            value={slide.fit}
            options={[
              { value: "cover", label: "Fill the slide" },
              { value: "contain", label: "Show all of it" },
            ]}
            onChange={(fit) => set(slide, { fit })}
          />
        </>
      );
    case "close":
      return <CloseFields slide={slide} onChange={onChange} />;
  }
}
