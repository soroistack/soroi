import { useEffect, useRef, useState } from "react";
import { ScreenBar } from "~/features/board/components/ScreenBar";
import { useElementSize } from "~/features/board/use-element-size";
import { DemoScreen } from "~/features/landing/components/DemoScreen";
import { BOARD_TITLE, demoScreens } from "~/features/landing/demo-board";

const MARGIN = 16;

export function OpenScreen({
  screenId,
  onScreen,
  onBack,
}: {
  screenId: string;
  onScreen: (screenId: string) => void;
  onBack: () => void;
}) {
  const index = demoScreens.findIndex((item) => item.id === screenId);
  const screen = demoScreens[index]!;
  const previous = demoScreens[index - 1];
  const next = demoScreens[index + 1];
  const root = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(host);
  const scale =
    size.width > 0 ? Math.min(1, (size.width - MARGIN * 2) / screen.width) : 0;

  // effect: the arrow keys and Escape work at once, like in the app.
  useEffect(() => root.current?.focus({ preventScroll: true }), []);

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="group"
      aria-label={screen.name}
      className="flex min-h-0 flex-1 flex-col outline-none"
      onKeyDown={(event) => {
        if (event.key === "Escape") onBack();
        else if (event.key === "ArrowLeft" && previous) onScreen(previous.id);
        else if (event.key === "ArrowRight" && next) onScreen(next.id);
      }}
    >
      <ScreenBar
        title={<p className="truncate text-sm font-semibold">{screen.name}</p>}
        details={[BOARD_TITLE, screen.section, `${screen.width} px`].join(
          " · ",
        )}
        place={`${index + 1} / ${demoScreens.length}`}
        onBack={onBack}
        onPrevious={previous && (() => onScreen(previous.id))}
        onNext={next && (() => onScreen(next.id))}
      />
      <div ref={setHost} className="bg-board min-h-0 flex-1 overflow-auto">
        {scale > 0 ? (
          <div
            className="mx-auto my-4"
            style={{
              width: screen.width * scale,
              height: screen.height * scale,
            }}
          >
            <div
              className="origin-top-left"
              style={{ width: screen.width, transform: `scale(${scale})` }}
            >
              <DemoScreen id={screen.id} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
