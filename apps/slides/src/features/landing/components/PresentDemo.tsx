import type { ChannelMessage } from "~/features/present/position";
import { useEffect, useId, useRef, useState } from "react";
import { demoDeck, demoLook } from "~/features/landing/demo-deck";
import { Presenter } from "~/features/present/components/Presenter";
import { channelName } from "~/features/present/position";
import { SlideView } from "~/features/slides/components/SlideView";

// The real presenter. What the speaker view would show follows it over the same channel.
export function PresentDemo() {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const inView = useRef(false);
  const [at, setAt] = useState(0);

  // effect: listens to the presenter, and takes the arrow keys only while the deck is on screen.
  useEffect(() => {
    const channel = new BroadcastChannel(channelName(id));
    channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
      if (event.data.type === "position") setAt(event.data.position.at);
    };
    const view = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry?.isIntersecting ?? false;
      },
      { threshold: 0.6 },
    );
    if (root.current) view.observe(root.current);
    return () => {
      channel.close();
      view.disconnect();
    };
  }, [id]);

  const next = demoDeck[at + 1];
  return (
    <div className="slides-follow bg-raised rounded-control flex flex-col gap-4 p-2 sm:p-3">
      <div ref={root} className="slides-presenter">
        <Presenter
          slides={demoDeck}
          look={demoLook}
          mode="inline"
          deckId={id}
          takesKey={(event) =>
            document.fullscreenElement !== null ||
            (inView.current &&
              ["ArrowLeft", "ArrowRight"].includes(event.key) &&
              !(event.target as HTMLElement).closest("input, textarea, select"))
          }
        />
      </div>
      <div className="grid grid-cols-3 gap-4 p-2 sm:gap-6">
        <div className="col-span-2 flex flex-col gap-1.5">
          <span className="text-fg-subtle text-caption">Your notes</span>
          <p className="slides-notes text-base leading-relaxed sm:text-lg">
            {demoDeck[at]?.notes}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-fg-subtle text-caption">Next</span>
          {next ? (
            <SlideView slide={next} look={demoLook} className="rounded-chip" />
          ) : (
            <p className="text-fg-muted text-sm">That was the last slide.</p>
          )}
        </div>
      </div>
    </div>
  );
}
