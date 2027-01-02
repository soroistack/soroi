import type { ReactNode } from "react";
import type { ScreenSummary } from "~/features/prototypes/prototypes";
import { useEffect, useRef, useState } from "react";
import { screenHeight } from "~/features/board/board-layout";
import { ScreenBar } from "~/features/board/components/ScreenBar";
import { useElementSize } from "~/features/board/use-element-size";
import { frameKey, frameUrl } from "~/features/frames/frames";

const MARGIN = 32;

// One screen at full size and live: its links, tabs and menus work. Wider screens than the
// window are scaled down to fit. Left and right arrows step through the board, Escape goes back.
export function ScreenView({
  board,
  screenId,
  share,
  onBack,
  onScreen,
  actions,
}: {
  board: {
    title: string;
    componentsVersion: number;
    screens: Omit<ScreenSummary, "updatedAt">[];
  };
  screenId: string;
  share: string | null;
  onBack: () => void;
  onScreen: (screenId: string) => void;
  actions?: ReactNode;
}) {
  const index = board.screens.findIndex((item) => item.id === screenId);
  const screen = board.screens[index];
  const previous = board.screens[index - 1];
  const next = board.screens[index + 1];
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(host);
  const frame = useRef<HTMLIFrameElement>(null);
  const [measured, setMeasured] = useState<number | undefined>(undefined);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data as { type?: string; height?: number };
      if (data?.type === "soroi:height" && typeof data.height === "number")
        setMeasured(data.height);
    };
    window.addEventListener("message", onMessage);
    frame.current?.contentWindow?.postMessage({ type: "soroi:measure" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onBack();
      else if (event.key === "ArrowLeft" && previous) onScreen(previous.id);
      else if (event.key === "ArrowRight" && next) onScreen(next.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, onBack, onScreen, previous]);

  if (!screen)
    return (
      <p className="text-fg-subtle p-8 text-sm">
        This screen is no longer on the board.
      </p>
    );

  const scale =
    size.width > 0 ? Math.min(1, (size.width - MARGIN * 2) / screen.width) : 0;
  const height = screenHeight(screen, measured);

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <ScreenBar
        title={
          <h1 className="truncate text-sm font-semibold">{screen.name}</h1>
        }
        details={[
          board.title,
          screen.section,
          `${screen.width} px`,
          screen.note,
        ]
          .filter(Boolean)
          .join(" · ")}
        place={`${index + 1} / ${board.screens.length}`}
        onBack={onBack}
        onPrevious={previous && (() => onScreen(previous.id))}
        onNext={next && (() => onScreen(next.id))}
        actions={actions}
      />
      <div ref={setHost} className="bg-board min-h-0 flex-1 overflow-auto">
        {scale > 0 ? (
          <div
            className="relative mx-auto my-8"
            style={{ width: screen.width * scale, height: height * scale }}
          >
            <iframe
              ref={frame}
              key={screen.id}
              title={screen.name}
              src={frameUrl(screen.id, frameKey(screen, board), share)}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              className="absolute top-0 left-0 origin-top-left border-0 bg-white"
              style={{
                width: screen.width,
                height,
                transform: `scale(${scale})`,
              }}
            />
          </div>
        ) : null}
      </div>
    </main>
  );
}
