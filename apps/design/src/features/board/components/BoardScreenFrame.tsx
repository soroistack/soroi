import { useEffect, useRef } from "react";

// One screen on the board, at its real width in board coordinates. The board scales the whole
// layer, so the frame never takes pointer input: dragging and wheel go to the board.
export function BoardScreenFrame({
  id,
  src,
  title,
  x,
  y,
  width,
  height,
  onHeight,
}: {
  id: string;
  src: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  onHeight: (id: string, height: number) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data as { type?: string; height?: number };
      if (data?.type === "soroi:height" && typeof data.height === "number")
        onHeight(id, data.height);
    };
    window.addEventListener("message", onMessage);
    frame.current?.contentWindow?.postMessage({ type: "soroi:measure" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, [id, onHeight]);

  return (
    <iframe
      ref={frame}
      title={title}
      src={src}
      tabIndex={-1}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      className="pointer-events-none absolute border-0 bg-white"
      style={{ left: x, top: y, width, height }}
    />
  );
}
