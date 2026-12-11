import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { Slide } from "~/features/canvas/slide-svg";
import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { renderSlide, slideKey } from "~/features/canvas/slide-svg";

export function SlideThumb({
  slide,
  files,
  className,
}: {
  slide: Slide;
  files: BinaryFiles;
  className?: string;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  const key = slideKey(slide);
  useEffect(() => {
    let live = true;
    void renderSlide(slide, files).then((html) => live && setSvg(html));
    return () => {
      live = false;
    };
  }, [key, files]);
  return (
    <div
      className={cn("slide-svg overflow-hidden rounded-md bg-white", className)}
      style={{
        aspectRatio: `${slide.frame.width} / ${slide.frame.height}`,
      }}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
