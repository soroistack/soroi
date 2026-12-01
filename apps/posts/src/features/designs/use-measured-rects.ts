import type { RefObject } from "react";
import type { Rect } from "~/features/designs/snap";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

function same(a: Record<string, Rect>, b: Record<string, Rect>) {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => {
    const x = a[key];
    const y = b[key];
    return (
      x &&
      y &&
      Math.abs(x.x - y.x) < 0.5 &&
      Math.abs(x.y - y.y) < 0.5 &&
      Math.abs(x.w - y.w) < 0.5 &&
      Math.abs(x.h - y.h) < 0.5
    );
  });
}

// Where every element really is, in pixels of the size being edited. Text height depends on the
// font and the words, so the editor measures the page instead of trusting the stored frames.
export function useMeasuredRects(
  root: RefObject<HTMLDivElement | null>,
  width: number,
) {
  const [rects, setRects] = useState<Record<string, Rect>>({});

  const measure = useCallback(() => {
    const element = root.current;
    if (!element) return {};
    const box = element.getBoundingClientRect();
    const scale = box.width / width;
    const result: Record<string, Rect> = {};
    for (const node of element.querySelectorAll<HTMLElement>("[data-node]")) {
      const rect = node.getBoundingClientRect();
      // Hidden elements have no box.
      if (rect.width === 0 && rect.height === 0) continue;
      result[node.dataset.node!] = {
        x: (rect.left - box.left) / scale,
        y: (rect.top - box.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    }
    return result;
  }, [root, width]);

  const update = useCallback(() => {
    const next = measure();
    setRects((previous) => (same(previous, next) ? previous : next));
  }, [measure]);

  // Layout reads must happen after the DOM changed: after every render.
  useLayoutEffect(update);

  // Fonts that finish loading and window resizes move text without a render.
  useEffect(() => {
    void document.fonts.ready.then(update);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  return { rects, measure };
}
