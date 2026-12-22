import type { DeckLook, Slide } from "~/features/decks/deck";
import type { ChannelMessage, Position } from "~/features/present/position";
import { useEffect, useRef, useState } from "react";
import { Button, cn } from "@soroi/ui";
import { useHydrated } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { buildSteps, deckTitle } from "~/features/decks/deck";
import {
  backward,
  channelName,
  forward,
  shownItems,
} from "~/features/present/position";
import { SlideView } from "~/features/slides/components/SlideView";

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

function elapsed(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The speaker's window: this slide, what comes next, the notes and a timer. It follows the
 * presentation in the other window and its arrow keys move it.
 */
export function SpeakerView({
  deckId,
  title,
  slides,
  look,
}: {
  deckId: string;
  title: string;
  slides: Slide[];
  look: DeckLook;
}) {
  // The server does not know the visitor's time zone, so times show after hydration.
  const hydrated = useHydrated();
  const [position, setPosition] = useState<Position>({ at: 0, step: 0 });
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const opened = new BroadcastChannel(channelName(deckId));
    channel.current = opened;
    opened.onmessage = (event: MessageEvent<ChannelMessage>) => {
      if (event.data.type === "position") setPosition(event.data.position);
    };
    opened.postMessage({ type: "hello" } satisfies ChannelMessage);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      opened.close();
      clearInterval(tick);
    };
  }, [deckId]);

  function go(next: Position) {
    setPosition(next);
    channel.current?.postMessage({
      type: "go",
      position: next,
    } satisfies ChannelMessage);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key))
        go(forward(slides, position));
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key))
        go(backward(slides, position));
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const current = slides[position.at];
  const steps = current ? buildSteps(current) : 0;
  const nextSlide = position.step < steps ? current : slides[position.at + 1];
  const nextShown = position.step < steps ? position.step + 1 : 0;

  return (
    <div className="bg-canvas text-fg fixed inset-0 z-50 flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-4">
        <h1 className="min-w-0 flex-1 truncate font-medium">
          {deckTitle(title)}
        </h1>
        <span
          className={cn(
            "text-fg-muted text-sm tabular-nums",
            !hydrated && "invisible",
          )}
        >
          {hydrated ? clock.format(now) : "00:00"}
        </span>
        <span className="text-2xl font-semibold tabular-nums">
          {elapsed(now - startedAt)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setStartedAt(Date.now())}
          title="Restart the timer"
        >
          <RotateCcw />
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="flex min-h-0 flex-col gap-3 lg:col-span-3">
          {current ? (
            <SlideView
              slide={current}
              look={look}
              shown={shownItems(slides, position)}
              className="rounded-lg"
            />
          ) : null}
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => go(backward(slides, position))}
            >
              <ChevronLeft />
              Back
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => go(forward(slides, position))}
            >
              Next
              <ChevronRight />
            </Button>
            <span className="text-fg-muted text-caption ml-2 tabular-nums">
              Slide {Math.min(position.at + 1, slides.length)} of{" "}
              {slides.length}
              {steps > 0 ? `, step ${position.step} of ${steps}` : ""}
            </span>
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-4 lg:col-span-2">
          <div className="flex flex-col gap-2">
            <span className="text-fg-subtle text-caption">Next</span>
            {nextSlide ? (
              <SlideView
                slide={nextSlide}
                look={look}
                shown={buildSteps(nextSlide) > 0 ? nextShown : Infinity}
                className="w-3/4 rounded-md"
              />
            ) : (
              <p className="text-fg-muted text-sm">That was the last slide.</p>
            )}
          </div>
          <div className="bg-surface rounded-panel min-h-0 flex-1 overflow-y-auto p-5">
            {current?.notes ? (
              <p className="text-xl leading-relaxed whitespace-pre-wrap">
                {current.notes}
              </p>
            ) : (
              <p className="text-fg-subtle">No notes for this slide.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
