import type { DeckLook, Slide, SlideKind } from "~/features/decks/deck";
import { useEffect, useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, FileDown, NotebookText, Play } from "lucide-react";
import { toast } from "sonner";
import { DeleteDeckButton } from "~/features/decks/components/DeleteDeckButton";
import { SaveStatus } from "~/features/decks/components/SaveStatus";
import {
  blankSlide,
  deckTitle,
  presentedSlides,
  slideId,
} from "~/features/decks/deck";
import { putInList } from "~/features/decks/deck-cache";
import { PrintDeck } from "~/features/editor/components/PrintDeck";
import { SlideList } from "~/features/editor/components/SlideList";
import { SlidePanel } from "~/features/editor/components/SlidePanel";
import { SlideStage } from "~/features/editor/components/SlideStage";
import { useDeckSync } from "~/features/editor/use-deck-sync";
import { Presenter } from "~/features/present/components/Presenter";
import { ShareButton } from "~/features/shares/components/ShareButton";
import { useTRPC } from "~/platform/trpc-client";

type DeckData = {
  deck: {
    id: string;
    title: string;
    slides: Slide[];
    look: DeckLook;
    revision: number;
    shareId: string | null;
    updatedAt: Date;
  };
  now: Date;
};

const RENAME_DELAY_MS = 600;

const openSpeakerView = (deckId: string) =>
  window.open(
    `/d/${deckId}?speaker=1`,
    `speaker-${deckId}`,
    "popup,width=1280,height=800",
  );

export function DeckScreen({ data }: { data: DeckData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { deck } = data;
  const [title, setTitle] = useState(deck.title);
  const [selectedId, setSelectedId] = useState(deck.slides[0]?.id ?? "");
  const [presenting, setPresenting] = useState<number | null>(null);
  const [printing, setPrinting] = useState(false);
  const renameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rename = useMutation(
    trpc.decks.rename.mutationOptions({
      onSuccess: (saved) => putInList(queryClient, trpc, saved),
      onError: (error) => toast.error(`Not renamed: ${error.message}`),
    }),
  );
  const { state, saveState, dispatch } = useDeckSync({
    deckId: deck.id,
    revision: deck.revision,
    state: { slides: deck.slides, look: deck.look },
    title: deck.title,
    onSaved: (slides) =>
      putInList(queryClient, trpc, {
        id: deck.id,
        slides,
        updatedAt: new Date(),
      }),
    onTitle: (next) => {
      if (!renameTimer.current) setTitle(next);
    },
  });
  const { slides, look } = state;
  const selectedAt = Math.max(
    0,
    slides.findIndex((slide) => slide.id === selectedId),
  );
  const selected = slides[selectedAt];

  function addSlide(kind: SlideKind) {
    const slide = blankSlide(kind);
    dispatch({ type: "put", slide, after: selected?.id ?? null });
    setSelectedId(slide.id);
  }

  function duplicate(slide: Slide) {
    const copy = { ...structuredClone(slide), id: slideId() };
    dispatch({ type: "put", slide: copy, after: slide.id });
    setSelectedId(copy.id);
  }

  function remove(slide: Slide) {
    const at = slides.findIndex((item) => item.id === slide.id);
    dispatch({ type: "delete", id: slide.id });
    if (slide.id === selected?.id)
      setSelectedId(slides[at + 1]?.id ?? slides[at - 1]?.id ?? "");
  }

  function present() {
    const shown = presentedSlides(slides);
    const at = selected
      ? shown.findIndex((slide) => slide.id === selected.id)
      : 0;
    setPresenting(Math.max(0, at));
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.key === "F5" ||
        ((event.metaKey || event.ctrlKey) && event.key === "Enter")
      ) {
        event.preventDefault();
        present();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    // The slides render first, then the print dialog opens.
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  useEffect(
    () => () => {
      if (renameTimer.current) clearTimeout(renameTimer.current);
    },
    [],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="bg-surface flex min-h-12 shrink-0 items-center gap-2 px-2 sm:px-3">
        <Link
          to="/"
          aria-label="All decks"
          title="All decks"
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg flex size-8 shrink-0 items-center justify-center transition-colors"
        >
          <ChevronLeft className="size-4" />
        </Link>
        <input
          value={title}
          placeholder="Untitled deck"
          aria-label="Deck title"
          autoFocus={deck.title === ""}
          maxLength={200}
          onChange={(event) => {
            const next = event.target.value;
            setTitle(next);
            putInList(queryClient, trpc, { id: deck.id, title: next });
            if (renameTimer.current) clearTimeout(renameTimer.current);
            renameTimer.current = setTimeout(() => {
              renameTimer.current = null;
              rename.mutate({ deckId: deck.id, title: next });
            }, RENAME_DELAY_MS);
          }}
          className="rounded-chip hover:bg-raised/60 focus-visible:bg-raised placeholder:text-fg-subtle min-w-0 flex-1 truncate bg-transparent px-2 py-1 text-base font-medium transition-colors outline-none sm:max-w-md"
        />
        <h1 className="sr-only">{deckTitle(title)}</h1>
        <SaveStatus
          state={saveState}
          updatedAt={deck.updatedAt}
          now={data.now}
        />
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPrinting(true)}
            title="Save every slide as a page of one PDF"
          >
            <FileDown />
            <span className="hidden lg:inline">PDF</span>
          </Button>
          <ShareButton deckId={deck.id} shareId={deck.shareId} />
          <DeleteDeckButton deckId={deck.id} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openSpeakerView(deck.id)}
            title="Open the speaker view in a new window"
          >
            <NotebookText />
            <span className="hidden lg:inline">Speaker view</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={present}
            title="Present (F5)"
            className="ml-1"
          >
            <Play />
            Present
          </Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <SlideList
          slides={slides}
          look={look}
          selectedId={selected?.id ?? ""}
          onSelect={setSelectedId}
          onOrder={(ids) => dispatch({ type: "order", ids })}
          onAdd={addSlide}
          onDuplicate={duplicate}
          onDelete={remove}
        />
        {selected ? (
          <>
            <SlideStage
              slide={selected}
              look={look}
              onNotes={(notes) =>
                dispatch({ type: "put", slide: { ...selected, notes } })
              }
            />
            <SlidePanel
              key={selected.id}
              deckId={deck.id}
              slide={selected}
              look={look}
              onSlide={(slide) => dispatch({ type: "put", slide })}
              onLook={(next) => dispatch({ type: "look", look: next })}
            />
          </>
        ) : (
          <div className="text-fg-muted grid flex-1 place-items-center text-sm">
            Add a slide to start.
          </div>
        )}
      </div>
      {presenting !== null ? (
        <Presenter
          slides={presentedSlides(slides)}
          look={look}
          start={presenting}
          mode="fullscreen"
          deckId={deck.id}
          onSpeaker={() => openSpeakerView(deck.id)}
          onClose={() => setPresenting(null)}
        />
      ) : null}
      {printing ? <PrintDeck slides={slides} look={look} /> : null}
    </div>
  );
}
