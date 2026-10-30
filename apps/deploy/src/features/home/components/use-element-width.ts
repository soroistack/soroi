import type { RefObject } from "react";
import { useEffect, useState } from "react";

// The element's width in CSS pixels. The server render uses the fallback.
export function useElementWidth(
  element: RefObject<HTMLElement | null>,
  fallback: number,
) {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next && next > 0) setWidth(Math.round(next));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);
  return width;
}
