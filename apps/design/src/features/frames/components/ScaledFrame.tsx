import { useState } from "react";
import { useElementSize } from "~/features/tweak/use-element-size";
import { cn } from "~/ui/class-names";

// An option rendered at a real screen width and scaled down to its box. Thumbnails take no
// pointer input; the full view can scroll the page inside.
export function ScaledFrame({
  src,
  title,
  width,
  interactive = false,
  className,
}: {
  src: string;
  title: string;
  width: number;
  interactive?: boolean;
  className?: string;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(host);
  const scale = size.width > 0 ? Math.min(1, size.width / width) : 0;
  return (
    <div
      ref={setHost}
      className={cn("relative overflow-hidden bg-white", className)}
    >
      {scale > 0 ? (
        <iframe
          title={title}
          src={src}
          loading="lazy"
          tabIndex={interactive ? 0 : -1}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          className={cn(
            "absolute top-0 left-0 origin-top-left border-0",
            !interactive && "pointer-events-none",
          )}
          style={{
            width,
            height: size.height / scale,
            transform: `scale(${scale})`,
          }}
        />
      ) : null}
    </div>
  );
}
