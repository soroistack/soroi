import type { DeckLook, Slide } from "~/features/decks/deck";
import type { ChannelMessage, Position } from "~/features/present/position";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  NotebookText,
  X,
} from "lucide-react";
import { PresenterButton } from "~/features/present/components/PresenterButton";
import {
  backward,
  channelName,
  forward,
  jump,
  shownItems,
} from "~/features/present/position";
import { playTransition } from "~/features/present/transition";
import { SlideLayer } from "~/features/slides/components/SlideLayer";

const IDLE_MS = 1800;
const SWIPE_PX = 50;
const NEXT_KEYS = [
  "ArrowRight",
  "ArrowDown",
  "PageDown",
  " ",
  "Enter",
  "l",
  "j",
];
const BACK_KEYS = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "h", "k"];

/**
 * Shows the slides one at a time. "fullscreen" covers the screen and closes with Esc.
 * "inline" sits in the page, for the public link, and can go full screen from there.
 * With a deckId it follows and drives the speaker view of the same deck.
 * takesKey leaves some keys to the page around the deck.
 */
export function Presenter({
  slides,
  look,
  start = 0,
  mode,
  deckId,
  takesKey,
  onSpeaker,
  onClose,
}: {
  slides: Slide[];
  look: DeckLook;
  start?: number;
  mode: "fullscreen" | "inline";
  deckId?: string;
  takesKey?: (event: KeyboardEvent) => boolean;
  onSpeaker?: () => void;
  onClose?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const layers = useRef(new Map<string, HTMLDivElement>());
  const [position, setPosition] = useState<Position>(() => jump(slides, start));
  const [leaving, setLeaving] = useState<Slide | null>(null);
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const touch = useRef<number | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const shownAt = useRef(position.at);
  const current = slides[position.at];

  function go(next: Position) {
    if (next.at !== position.at && current) setLeaving(current);
    setPosition(next);
  }

  useLayoutEffect(() => {
    if (shownAt.current === position.at) return;
    shownAt.current = position.at;
    const from = leaving ? layers.current.get(leaving.id) : null;
    const to = current ? layers.current.get(current.id) : null;
    if (!from || !to || from === to) {
      setLeaving(null);
      return;
    }
    let live = true;
    void playTransition(from, to).then(() => {
      if (live) setLeaving(null);
    });
    return () => {
      live = false;
    };
  }, [position.at]);

  const latest = useRef({ position, go });
  latest.current = { position, go };

  useEffect(() => {
    if (!deckId) return;
    const opened = new BroadcastChannel(channelName(deckId));
    channel.current = opened;
    opened.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data;
      if (message.type === "go") {
        latest.current.go({
          ...jump(slides, message.position.at),
          step: message.position.step,
        });
      }
      if (message.type === "hello") {
        opened.postMessage({
          type: "position",
          position: latest.current.position,
        } satisfies ChannelMessage);
      }
    };
    return () => {
      opened.close();
      channel.current = null;
    };
  }, [deckId, slides]);

  useEffect(() => {
    channel.current?.postMessage({
      type: "position",
      position,
    } satisfies ChannelMessage);
  }, [position]);

  useEffect(() => {
    wake();
    if (mode === "fullscreen")
      void root.current?.requestFullscreen?.().catch(() => {});
    function onFullscreen() {
      const on = document.fullscreenElement === root.current;
      setFull(on);
      if (!on && mode === "fullscreen") onClose?.();
    }
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (document.fullscreenElement === root.current)
        void document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (takesKey && !takesKey(event)) return;
      if (NEXT_KEYS.includes(event.key)) go(forward(slides, position));
      else if (BACK_KEYS.includes(event.key)) go(backward(slides, position));
      else if (event.key === "Home") go(jump(slides, 0));
      else if (event.key === "End") go(jump(slides, slides.length - 1));
      else if (event.key === "Escape" && mode === "fullscreen") onClose?.();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function wake() {
    setIdle(false);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }

  const covering = mode === "fullscreen" || full;
  const shown = [leaving, current].filter(
    (slide, at, all): slide is Slide =>
      !!slide && all.findIndex((item) => item?.id === slide.id) === at,
  );

  return (
    <div
      ref={root}
      tabIndex={-1}
      onMouseMove={wake}
      onTouchStart={(event) => {
        touch.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const from = touch.current;
        const to = event.changedTouches[0]?.clientX;
        touch.current = null;
        if (from === null || to === undefined) return;
        if (to - from > SWIPE_PX) go(backward(slides, position));
        else if (from - to > SWIPE_PX) go(forward(slides, position));
      }}
      className={cn(
        "group/presenter relative grid place-items-center overflow-hidden bg-black outline-none select-none",
        covering ? "fixed inset-0 z-50" : "aspect-video w-full rounded-xl",
        covering && idle && "cursor-none",
      )}
    >
      <div
        className="slide-box w-full"
        style={
          covering ? { width: "min(100vw, calc(100vh * 16 / 9))" } : undefined
        }
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          go(
            event.clientX < box.left + box.width / 4
              ? backward(slides, position)
              : forward(slides, position),
          );
        }}
      >
        {shown.map((slide) => (
          <div
            key={slide.id}
            ref={(element) => {
              if (element) layers.current.set(slide.id, element);
              else layers.current.delete(slide.id);
            }}
            aria-hidden={slide !== current}
            className="absolute inset-0"
          >
            <SlideLayer
              slide={slide}
              look={look}
              shown={
                slide === current ? shownItems(slides, position) : Infinity
              }
              drawing
            />
          </div>
        ))}
        {slides.length === 0 ? (
          <p className="absolute inset-0 grid place-items-center text-neutral-400">
            No slides yet.
          </p>
        ) : null}
      </div>
      <div
        className={cn(
          "absolute right-4 bottom-4 flex items-center gap-1 rounded-full bg-neutral-900/80 p-1 text-neutral-100 shadow-lg backdrop-blur transition-opacity duration-300",
          covering && idle ? "pointer-events-none opacity-0" : "opacity-100",
          !covering &&
            "opacity-0 group-hover/presenter:opacity-100 focus-within:opacity-100",
        )}
      >
        <PresenterButton
          label="Previous"
          onClick={() => go(backward(slides, position))}
        >
          <ChevronLeft className="size-4" />
        </PresenterButton>
        <span className="text-caption min-w-14 text-center tabular-nums">
          {Math.min(position.at + 1, slides.length)} / {slides.length}
        </span>
        <PresenterButton
          label="Next"
          onClick={() => go(forward(slides, position))}
        >
          <ChevronRight className="size-4" />
        </PresenterButton>
        {onSpeaker ? (
          <PresenterButton label="Speaker view" onClick={onSpeaker}>
            <NotebookText className="size-4" />
          </PresenterButton>
        ) : null}
        {mode === "inline" && !full ? (
          <PresenterButton
            label="Full screen"
            onClick={() =>
              void root.current?.requestFullscreen?.().catch(() => {})
            }
          >
            <Maximize className="size-4" />
          </PresenterButton>
        ) : null}
        {covering ? (
          <PresenterButton
            label="Close (Esc)"
            onClick={() =>
              mode === "fullscreen"
                ? onClose?.()
                : void document.exitFullscreen().catch(() => {})
            }
          >
            <X className="size-4" />
          </PresenterButton>
        ) : null}
      </div>
    </div>
  );
}
