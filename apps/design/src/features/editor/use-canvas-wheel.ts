import type { RefObject } from "react";
import type { EditorStore } from "~/features/editor/editor-store";
import { useEffect } from "react";
import { wheelDelta } from "~/features/editor/viewport-motion";

// A mouse wheel notch is about 100px; trackpad events are a few pixels each.
const NOTCH = 40;

// Wheel pans, ctrl or cmd + wheel and trackpad pinch zoom at the pointer. React's onWheel is
// passive, so it cannot stop the browser's own page zoom; a native listener can.
export function useCanvasWheel(
  store: EditorStore,
  containerRef: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const dy = wheelDelta(event, "y");
      const dx = wheelDelta(event, "x");
      if (event.ctrlKey || event.metaKey) {
        const box = container!.getBoundingClientRect();
        // A wheel notch zooms one step, like Figma; a pinch follows the fingers.
        const factor =
          Math.abs(dy) >= NOTCH ? (dy < 0 ? 1.25 : 0.8) : Math.exp(-dy * 0.012);
        store.motion.zoomAt(
          factor,
          event.clientX - box.left,
          event.clientY - box.top,
        );
        return;
      }
      const horizontal = event.shiftKey && dx === 0;
      const panX = horizontal ? dy : dx;
      const panY = horizontal ? 0 : dy;
      store.motion.panBy(
        panX,
        panY,
        Math.abs(panX) >= NOTCH || Math.abs(panY) >= NOTCH,
      );
    }
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, [store, containerRef]);
}
