import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { Slide } from "~/features/canvas/slide-svg";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { ChevronLeft, ChevronRight, Maximize, X } from "lucide-react";
import { PresenterButton } from "~/features/canvas/components/PresenterButton";
import {
  renderSlide,
  SLIDE_BACKGROUND,
  slideKey,
} from "~/features/canvas/slide-svg";

const IDLE_MS = 1800;
const SWIPE_PX = 50;

/**
 * Shows the slides one at a time. "fullscreen" covers the screen and closes with Esc.
 * "inline" sits in the page, for the public link, and can go full screen from there.
 */
export function Presenter({
  slides,
  files,
  start = 0,
  mode,
  onClose,
}: {
  slides: Slide[];
  files: BinaryFiles;
  start?: number;
  mode: "fullscreen" | "inline";
  onClose?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(
    Math.min(start, Math.max(0, slides.length - 1)),
  );
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const touch = useRef<number | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = (to: number) =>
    setCurrent(Math.max(0, Math.min(slides.length - 1, to)));

  // Renders the slide on screen first, then its neighbours, then the rest.
  useEffect(() => {
    let live = true;
    const queue = slides
      .map((slide, at) => ({ slide, at, key: slideKey(slide) }))
      .filter((item) => !svgs[item.key])
      .sort((a, b) => Math.abs(a.at - current) - Math.abs(b.at - current));
    void (async () => {
      for (const item of queue) {
        const html = await renderSlide(item.slide, files);
        if (!live) return;
        setSvgs((old) => ({ ...old, [item.key]: html }));
      }
    })();
    return () => {
      live = false;
    };
  }, [slides, files]);

  useEffect(() => {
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
      // The public page has one presenter and nothing to type in, so keys work page-wide.
      const next = [
        "ArrowRight",
        "ArrowDown",
        "PageDown",
        " ",
        "Enter",
        "l",
        "j",
      ];
      const back = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "h", "k"];
      if (next.includes(event.key)) go(current + 1);
      else if (back.includes(event.key)) go(current - 1);
      else if (event.key === "Home") go(0);
      else if (event.key === "End") go(slides.length - 1);
      else if (event.key === "Escape" && mode === "fullscreen") onClose?.();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, slides.length]);

  function wake() {
    setIdle(false);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }

  const covering = mode === "fullscreen" || full;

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
        if (to - from > SWIPE_PX) go(current - 1);
        else if (from - to > SWIPE_PX) go(current + 1);
      }}
      className={cn(
        "group/presenter relative overflow-hidden outline-none select-none",
        covering ? "fixed inset-0 z-50" : "aspect-video w-full rounded-xl",
        covering && idle && "cursor-none",
      )}
      style={{ background: SLIDE_BACKGROUND }}
    >
      {slides.map((slide, at) => {
        const html = svgs[slideKey(slide)];
        const offset = at - current;
        if (Math.abs(offset) > 1) return null;
        return (
          <div
            key={slide.frame.id}
            aria-hidden={offset !== 0}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              go(
                event.clientX < box.left + box.width / 3
                  ? current - 1
                  : current + 1,
              );
            }}
            className="slide-svg presenter-slide absolute inset-0"
            style={{
              transform: `translateX(${offset * 100}%)`,
              opacity: offset === 0 ? 1 : 0,
            }}
            dangerouslySetInnerHTML={html ? { __html: html } : undefined}
          />
        );
      })}
      {slides.length === 0 ? (
        <p className="absolute inset-0 grid place-items-center text-neutral-500">
          No slides yet.
        </p>
      ) : null}
      <div
        className={cn(
          "absolute right-4 bottom-4 flex items-center gap-1 rounded-full bg-neutral-900/80 p-1 text-neutral-100 shadow-lg backdrop-blur transition-opacity duration-300",
          covering && idle ? "pointer-events-none opacity-0" : "opacity-100",
          !covering &&
            "opacity-0 group-hover/presenter:opacity-100 focus-within:opacity-100",
        )}
      >
        <PresenterButton label="Previous slide" onClick={() => go(current - 1)}>
          <ChevronLeft className="size-4" />
        </PresenterButton>
        <span className="min-w-14 px-1 text-center text-sm tabular-nums">
          {slides.length === 0 ? 0 : current + 1} / {slides.length}
        </span>
        <PresenterButton label="Next slide" onClick={() => go(current + 1)}>
          <ChevronRight className="size-4" />
        </PresenterButton>
        {covering ? (
          <PresenterButton
            label="Stop presenting"
            onClick={() =>
              mode === "fullscreen"
                ? onClose?.()
                : void document.exitFullscreen()
            }
          >
            <X className="size-4" />
          </PresenterButton>
        ) : (
          <PresenterButton
            label="Full screen"
            onClick={() => void root.current?.requestFullscreen?.()}
          >
            <Maximize className="size-4" />
          </PresenterButton>
        )}
      </div>
    </div>
  );
}
