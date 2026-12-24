import { useEffect, useRef, useState } from "react";
import { BoardCanvas } from "~/features/board/components/BoardCanvas";
import { DemoScreen } from "~/features/landing/components/DemoScreen";
import { OpenScreen } from "~/features/landing/components/OpenScreen";
import { demoScreens } from "~/features/landing/demo-board";

const board = { componentsVersion: 1, screens: demoScreens };
const nothing = () => undefined;

// The app's own board and the page of one screen, without a server.
export function AroundDemo() {
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(false);

  // effect: after Escape the arrow keys go on working, so the board gets the focus back.
  useEffect(() => {
    if (open) opened.current = true;
    else if (opened.current)
      box.current
        ?.querySelector<HTMLElement>("[tabindex='0']")
        ?.focus({ preventScroll: true });
  }, [open]);

  return (
    <div
      ref={box}
      className="rounded-panel shadow-panel flex h-112 flex-col overflow-hidden sm:h-120"
    >
      {open ? (
        <OpenScreen
          key={open}
          screenId={open}
          onScreen={setOpen}
          onBack={() => setOpen(null)}
        />
      ) : (
        <BoardCanvas
          board={board}
          share={null}
          cursors={[]}
          onCursor={nothing}
          onOpen={setOpen}
          renderScreen={(id) => <DemoScreen id={id} />}
        />
      )}
    </div>
  );
}
