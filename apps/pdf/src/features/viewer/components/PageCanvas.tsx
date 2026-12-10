import type { PDFPageProxy, PageViewport } from "~/features/viewer/pdfjs";
import { useEffect, useRef } from "react";
import { renderPage } from "~/features/viewer/pdfjs";

// The picture of one page. It draws only while `visible`, and gives the memory back otherwise.
export function PageCanvas({
  page,
  viewport,
  visible,
}: {
  page: PDFPageProxy;
  viewport: PageViewport;
  visible: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  // pdf.js draws into a canvas element, so the drawing runs after the element exists.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    if (!visible) {
      element.width = 0;
      element.height = 0;
      return;
    }
    let task: Awaited<ReturnType<typeof renderPage>> | null = null;
    let stopped = false;
    void renderPage(page, element, viewport).then((started) => {
      task = started;
      if (stopped) started.cancel();
      started.promise.catch(() => {
        // A cancelled render rejects. The next render replaces it.
      });
    });
    return () => {
      stopped = true;
      task?.cancel();
    };
  }, [page, viewport, visible]);

  return (
    <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
  );
}
