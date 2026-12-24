import type { Rect } from "~/features/designs/snap";
import { useEffect, useRef, useState } from "react";
import { EditorOverlay } from "~/features/designs/components/EditorOverlay";
import { neighborGaps } from "~/features/designs/snap";

type Measured = { w: number; h: number; title: Rect; button: Rect };

const nothing = () => undefined;

const rectOf = (element: HTMLElement): Rect => ({
  x: element.offsetLeft,
  y: element.offsetTop,
  w: element.offsetWidth,
  h: element.offsetHeight,
});

// The last sheet: an empty canvas where Sign in is the first element and snaps to the middle.
export function EmptyCanvas({ signInHref }: { signInHref: string }) {
  const board = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const button = useRef<HTMLAnchorElement>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [placed, setPlaced] = useState(false);

  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const resize = new ResizeObserver(() =>
      setMeasured({
        w: element.offsetWidth,
        h: element.offsetHeight,
        title: rectOf(title.current!),
        button: rectOf(button.current!),
      }),
    );
    resize.observe(element);
    const view = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setPlaced(true);
      },
      { threshold: 0.6 },
    );
    view.observe(element);
    return () => {
      resize.disconnect();
      view.disconnect();
    };
  }, []);

  const others = measured ? [measured.title] : [];
  return (
    <section id="yours" data-sheet="yours" className="mx-auto w-full max-w-4xl">
      <div
        ref={board}
        data-placed={placed || undefined}
        className="posts-empty design-card bg-surface"
      >
        <h2
          ref={title}
          className="trail-title font-display absolute top-10 left-6 font-semibold sm:top-14 sm:left-12"
        >
          Your post here
        </h2>
        <a
          ref={button}
          href={signInHref}
          className="posts-first bg-accent text-accent-ink rounded-control inline-flex h-16 items-center px-10 text-xl font-semibold"
        >
          Sign in
        </a>
        {measured && placed ? (
          <div className="posts-guides">
            <EditorOverlay
              rects={{ button: measured.button }}
              selected={["button"]}
              width={measured.w}
              height={measured.h}
              guides={[]}
              gaps={neighborGaps(measured.button, others, measured).map(
                (gap) => ({ gap, editable: false }),
              )}
              textSelected={false}
              onHandleDown={nothing}
              onGapSet={nothing}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
