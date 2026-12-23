import type { DeckOp, DeckState } from "~/features/decks/deck";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { applyOp } from "~/features/decks/deck";
import { trpcClient } from "~/platform/trpc-client";

export type SaveState = "idle" | "saved" | "saving" | "failed";

const SAVE_DELAY_MS = 600;
const POLL_MS = 4000;

/** Two puts of one slide in a row become one, so typing sends one change per save. */
function queue(ops: DeckOp[], op: DeckOp) {
  const last = ops.at(-1);
  if (
    op.type === "put" &&
    last?.type === "put" &&
    last.slide.id === op.slide.id
  ) {
    return [...ops.slice(0, -1), { ...last, slide: op.slide }];
  }
  if (op.type === "look" && last?.type === "look")
    return [...ops.slice(0, -1), op];
  return [...ops, op];
}

/**
 * Keeps the deck and the server in step. Edits change the screen at once and go out as ops a
 * moment later. Every few seconds the editor asks for changes from other people and agents; their
 * deck comes back with this editor's unsent ops put on top.
 */
export function useDeckSync(input: {
  deckId: string;
  revision: number;
  state: DeckState;
  title: string;
  onSaved: (slides: number) => void;
  onTitle: (title: string) => void;
}) {
  const { deckId } = input;
  const [state, setState] = useState(input.state);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const revision = useRef(input.revision);
  const pending = useRef<DeckOp[]>([]);
  const sending = useRef<DeckOp[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef(input);
  callbacks.current = input;

  const busy = () => timer.current !== null || sending.current.length > 0;

  function takeRemote(remote: DeckState) {
    setState([...sending.current, ...pending.current].reduce(applyOp, remote));
  }

  async function flush() {
    timer.current = null;
    if (sending.current.length > 0 || pending.current.length === 0) return;
    sending.current = pending.current;
    pending.current = [];
    try {
      const result = await trpcClient.decks.save.mutate({
        deckId,
        base: revision.current,
        ops: sending.current,
      });
      revision.current = result.revision;
      sending.current = [];
      if (result.state) takeRemote(result.state);
      callbacks.current.onSaved(result.slides);
      if (pending.current.length > 0) schedule();
      else setSaveState("saved");
    } catch (error) {
      // The ops stay queued, so the next edit or the page staying open tries again.
      pending.current = [...sending.current, ...pending.current];
      sending.current = [];
      setSaveState("failed");
      toast.error(`Not saved: ${(error as Error).message}`);
    }
  }

  function schedule() {
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }

  function dispatch(op: DeckOp) {
    setState((current) => applyOp(current, op));
    pending.current = queue(pending.current, op);
    schedule();
  }

  useEffect(() => {
    const poll = setInterval(async () => {
      if (
        document.visibilityState !== "visible" ||
        busy() ||
        pending.current.length > 0
      )
        return;
      try {
        const changes = await trpcClient.decks.changes.query({
          deckId,
          known: revision.current,
        });
        if (!changes || busy() || pending.current.length > 0) return;
        revision.current = changes.revision;
        takeRemote({ slides: changes.slides, look: changes.look });
        callbacks.current.onTitle(changes.title);
      } catch {
        // A missed poll is retried on the next tick.
      }
    }, POLL_MS);
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (busy() || pending.current.length > 0) event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearInterval(poll);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (timer.current) {
        clearTimeout(timer.current);
        void flush();
      }
    };
  }, [deckId]);

  return { state, saveState, dispatch };
}
