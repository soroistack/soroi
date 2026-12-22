import type { RefObject } from "react";
import { useEffect, useState } from "react";

/**
 * True while the element is on screen or within `margin` pixels of it. Pages far away drop their
 * canvas, so a long PDF does not fill the memory.
 */
export function useNearViewport(ref: RefObject<Element | null>, margin = 1200) {
  const [near, setNear] = useState(false);
  // IntersectionObserver is the only way to learn when an element scrolls into view.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry?.isIntersecting ?? false),
      { rootMargin: `${margin}px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin]);
  return near;
}
