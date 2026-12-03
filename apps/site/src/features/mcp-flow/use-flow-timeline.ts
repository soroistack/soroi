import type { RefObject } from "react";
import { useEffect, useState } from "react";
import {
  finalFrame,
  frameAt,
  LOOP_MS,
  sameFrame,
  startFrame,
} from "~/features/mcp-flow/flow-timeline";

// The server renders the finished state. In the browser the story plays only while the stage is on screen,
// and starts again from the top each time it comes back. Reduced motion keeps the finished state.
export function useFlowTimeline(stage: RefObject<HTMLElement | null>) {
  const [frame, setFrame] = useState(finalFrame);

  useEffect(() => {
    const node = stage.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    setFrame(startFrame);
    let raf = 0;
    let start = 0;

    const tick = (now: number) => {
      if (!start) start = now;
      const next = frameAt((now - start) % LOOP_MS);
      setFrame((prev) => (sameFrame(prev, next) ? prev : next));
      raf = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        cancelAnimationFrame(raf);
        start = 0;
        if (entry?.isIntersecting) raf = requestAnimationFrame(tick);
        else setFrame(startFrame);
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [stage]);

  return frame;
}
