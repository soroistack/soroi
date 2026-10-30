import type { RefObject } from "react";
import { useEffect, useLayoutEffect, useRef } from "react";

// Calls onFrame with seconds of running time on each animation frame. Time stops while the
// element is off screen or the tab is hidden, so nothing jumps when it comes back.
export function useOrbitClock(
  element: RefObject<Element | null>,
  onFrame: (seconds: number) => void,
  enabled: boolean,
) {
  const callback = useRef(onFrame);
  useLayoutEffect(() => {
    callback.current = onFrame;
  });

  useEffect(() => {
    const target = element.current;
    if (!enabled || !target) return;
    let frame = 0;
    let elapsed = 0;
    let last: number | null = null;
    let onScreen = true;
    let visible = document.visibilityState === "visible";

    const tick = (now: number) => {
      // Long gaps (a slow frame, a debugger) count as one frame.
      elapsed += last === null ? 0 : Math.min(now - last, 100) / 1000;
      last = now;
      callback.current(elapsed);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = null;
      if (onScreen && visible) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      sync();
    });
    observer.observe(target);
    const onVisibility = () => {
      visible = document.visibilityState === "visible";
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [element, enabled]);
}
