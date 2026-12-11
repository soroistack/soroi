import type { EditorHandle } from "~/features/canvas/components/SlideEditor";
import type { SaveState } from "~/features/canvas/components/use-deck-sync";
import type { SceneElement } from "~/features/decks/scene";
import { useEffect, useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, FileDown, Play } from "lucide-react";
import { toast } from "sonner";
import { DeleteDeckButton } from "~/features/decks/components/DeleteDeckButton";
import { LazySlideEditor } from "~/features/decks/components/LazySlideEditor";
import { SaveStatus } from "~/features/decks/components/SaveStatus";
import { putInList } from "~/features/decks/deck-cache";
import { deckTitle } from "~/features/decks/scene";
import { ShareButton } from "~/features/shares/components/ShareButton";
import { useTRPC } from "~/platform/trpc-client";

type DeckData = {
  deck: {
    id: string;
    title: string;
    elements: SceneElement[];
    slideOrder: string[];
    revision: number;
    shareId: string | null;
    updatedAt: Date;
  };
  now: Date;
};

const RENAME_DELAY_MS = 600;

export function DeckScreen({ data }: { data: DeckData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { deck } = data;
  const [title, setTitle] = useState(deck.title);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const editor = useRef<EditorHandle | null>(null);
  const renameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rename = useMutation(
    trpc.decks.rename.mutationOptions({
      onSuccess: (saved) => putInList(queryClient, trpc, saved),
      onError: (error) => toast.error(`Not renamed: ${error.message}`),
    }),
  );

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
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg flex size-8 shrink-0 items-center justify-center"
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
            renameTimer.current = setTimeout(
              () => rename.mutate({ deckId: deck.id, title: next }),
              RENAME_DELAY_MS,
            );
          }}
          className="rounded-chip hover:bg-raised/60 focus-visible:bg-raised placeholder:text-fg-subtle min-w-0 flex-1 truncate bg-transparent px-2 py-1 text-base font-medium outline-none sm:max-w-md"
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
            onClick={() => editor.current?.print()}
            title="Save every slide as a page of one PDF"
          >
            <FileDown />
            <span className="hidden lg:inline">PDF</span>
          </Button>
          <ShareButton deckId={deck.id} shareId={deck.shareId} />
          <DeleteDeckButton deckId={deck.id} />
          <Button
            variant="primary"
            size="sm"
            onClick={() => editor.current?.present()}
            title="Present (F5)"
            className="ml-1"
          >
            <Play />
            Present
          </Button>
        </div>
      </div>
      <LazySlideEditor
        deck={deck}
        title={title}
        handle={editor}
        onSaveState={setSaveState}
        onSlides={(slides) =>
          putInList(queryClient, trpc, {
            id: deck.id,
            slides,
            updatedAt: new Date(),
          })
        }
      />
    </div>
  );
}
