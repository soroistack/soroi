import type { DeckLook, Slide } from "~/features/decks/deck";
import { useRef, useState } from "react";
import { changeKind, SLIDE_KINDS, slideSchema } from "~/features/decks/deck";
import { FieldSelect } from "~/features/editor/components/FieldSelect";
import { FieldToggle } from "~/features/editor/components/FieldToggle";
import { LookFields } from "~/features/editor/components/LookFields";
import { SlideFields } from "~/features/editor/components/SlideFields";

/**
 * The fields of the selected slide and the deck's look. A change is saved only while the
 * slide is complete, like a title that is not empty; until then the panel says what is missing.
 */
export function SlidePanel({
  deckId,
  slide,
  look,
  onSlide,
  onLook,
}: {
  deckId: string;
  slide: Slide;
  look: DeckLook;
  onSlide: (slide: Slide) => void;
  onLook: (look: DeckLook) => void;
}) {
  const [draft, setDraft] = useState(slide);
  const [seen, setSeen] = useState(slide);
  const [problem, setProblem] = useState<string | null>(null);
  const sent = useRef(slide);
  if (seen !== slide) {
    setSeen(slide);
    if (slide !== sent.current) {
      setDraft(slide);
      setProblem(null);
    }
  }

  function change(next: Slide) {
    setDraft(next);
    const checked = slideSchema.safeParse(next);
    if (!checked.success) {
      const issue = checked.error.issues[0];
      setProblem(
        `Not saved yet: ${issue?.path.join(" ") || "slide"} ${issue?.message.toLowerCase() ?? ""}`.trim(),
      );
      return;
    }
    setProblem(null);
    sent.current = next;
    onSlide(next);
  }

  return (
    <aside
      aria-label="Slide"
      className="bg-surface/60 flex w-72 shrink-0 flex-col overflow-y-auto lg:w-80"
    >
      <div className="flex flex-col gap-4 p-4">
        <FieldSelect
          name="kind"
          label="Kind"
          value={draft.kind}
          options={SLIDE_KINDS.map(({ kind, label }) => ({
            value: kind,
            label,
          }))}
          onChange={(kind) => change(changeKind(draft, kind))}
        />
        <SlideFields deckId={deckId} slide={draft} onChange={change} />
        {problem ? <p className="text-danger text-caption">{problem}</p> : null}
        <FieldToggle
          label="Build"
          hint="Show the items one per click."
          checked={draft.build}
          onChange={(build) => change({ ...draft, build })}
        />
        <FieldToggle
          label="Appendix"
          hint="Presenting stops before it."
          checked={draft.appendix}
          onChange={(appendix) => change({ ...draft, appendix })}
        />
      </div>
      <LookFields look={look} onChange={onLook} />
    </aside>
  );
}
