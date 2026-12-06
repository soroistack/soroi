import type { Tweak } from "~/features/tweak/use-tweak";
import { useState } from "react";
import { SelectionOverlay } from "~/features/tweak/components/SelectionOverlay";
import { useElementSize } from "~/features/tweak/use-element-size";

const MARGIN = 32;

// The option at the chosen screen width, scaled down to fit. The tweak frame runs no scripts and
// Design edits its DOM. The preview frame runs the page's scripts in an opaque origin, so they never
// reach Design. The tweak frame stays loaded under the preview, so undo survives a look at it.
export function OptionCanvas({
  html,
  previewHtml,
  mode,
  width,
  tweak,
}: {
  html: string;
  previewHtml: string | null;
  mode: "tweak" | "preview";
  width: number;
  tweak: Tweak;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(host);
  const scale =
    size.width > 0 ? Math.min(1, (size.width - MARGIN * 2) / width) : 1;
  const height =
    size.height > 0 ? Math.max(320, (size.height - MARGIN * 2) / scale) : 900;

  return (
    <div
      ref={setHost}
      className="bg-board relative flex min-h-0 min-w-0 flex-1 justify-center overflow-hidden"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) tweak.select(null);
      }}
    >
      {size.width > 0 ? (
        <div
          className="relative mt-8 shrink-0"
          style={{ width: width * scale, height: height * scale }}
        >
          <div
            className="shadow-panel absolute top-0 left-0 origin-top-left overflow-hidden rounded-sm bg-white"
            style={{ width, height, transform: `scale(${scale})` }}
          >
            <iframe
              ref={tweak.frameRef}
              title="Option"
              srcDoc={html}
              sandbox="allow-same-origin"
              onLoad={tweak.onLoad}
              className="block size-full border-0"
            />
            {mode === "preview" && previewHtml !== null ? (
              <iframe
                title="Option preview"
                srcDoc={previewHtml}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                className="absolute inset-0 block size-full border-0 bg-white"
              />
            ) : null}
          </div>
          {mode === "tweak" ? (
            <SelectionOverlay tweak={tweak} scale={scale} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
