import type { PDFPageProxy, PageViewport } from "~/features/viewer/pdfjs";
import { useEffect, useRef } from "react";
import { pdfjs } from "~/features/viewer/pdfjs";

// The invisible text over the page picture. It lets people select and copy text, and the
// highlighter marks what they select.
export function TextLayer({
  page,
  viewport,
  visible,
  active,
}: {
  page: PDFPageProxy;
  viewport: PageViewport;
  visible: boolean;
  active: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);

  // pdf.js builds the text spans in a DOM element it owns.
  useEffect(() => {
    const element = container.current;
    if (!element || !visible) return;
    let layer: { cancel(): void } | null = null;
    let stopped = false;
    void pdfjs().then((lib) => {
      if (stopped) return;
      element.replaceChildren();
      const built = new lib.TextLayer({
        textContentSource: page.streamTextContent(),
        container: element,
        viewport,
      });
      layer = built;
      built.render().catch(() => {
        // A cancelled layer rejects. The next one replaces it.
      });
    });
    return () => {
      stopped = true;
      layer?.cancel();
      element.replaceChildren();
    };
  }, [page, viewport, visible]);

  return (
    <div
      ref={container}
      className="textLayer"
      data-active={active || undefined}
    />
  );
}
