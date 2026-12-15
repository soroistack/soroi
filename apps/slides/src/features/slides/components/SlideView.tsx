import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";
import { SlideLayer } from "~/features/slides/components/SlideLayer";

/** A slide in a 16:9 box of any width: thumbnails, the editor and the PDF. */
export function SlideView({
  className,
  ...props
}: ComponentProps<typeof SlideLayer>) {
  return (
    <div className={cn("slide-box", className)}>
      <SlideLayer {...props} />
    </div>
  );
}
