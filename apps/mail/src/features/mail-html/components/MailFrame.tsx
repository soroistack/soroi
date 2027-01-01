import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { ImageOff } from "lucide-react";
import { onPress } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

const SANDBOX = "allow-same-origin allow-popups allow-popups-to-escape-sandbox";
const MAX_HEIGHT = 20_000;

export function MailFrame({
  box,
  messageId,
  images,
  onShowImages,
}: {
  box: number;
  messageId: string;
  images: boolean;
  onShowImages: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);
  const [blocked, setBlocked] = useState(0);
  const measure = () => {
    const page = frame.current?.contentDocument;
    if (!page?.body) return;
    page.addEventListener("keydown", onPress);
    setBlocked(
      Number(
        page
          .querySelector('meta[name="blocked-images"]')
          ?.getAttribute("content") ?? 0,
      ),
    );
    setHeight(
      Math.min(
        MAX_HEIGHT,
        Math.ceil(
          Math.max(
            48,
            page.body.scrollHeight,
            page.body.getBoundingClientRect().height,
          ),
        ),
      ),
    );
  };
  return (
    <div className="flex flex-col gap-2">
      {blocked > 0 && !images ? (
        <div className="bg-raised/60 rounded-control flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 pr-1.5 pl-3 text-sm">
          <ImageOff className="text-fg-subtle size-4 shrink-0" />
          <span className="text-fg-muted min-w-0 flex-1">
            Images are off. Loading them tells the sender that you opened this
            mail.
          </span>
          <Button size="sm" variant="ghost" onClick={onShowImages}>
            Show images
            <KeyHint id="images" />
          </Button>
        </div>
      ) : null}
      <iframe
        ref={frame}
        key={String(images)}
        title="Mail"
        src={`/api/mail-html/${messageId}?box=${box}${images ? "&images=1" : ""}`}
        sandbox={SANDBOX}
        referrerPolicy="no-referrer"
        onLoad={measure}
        style={{ height }}
        className="rounded-control w-full bg-white"
      />
    </div>
  );
}
