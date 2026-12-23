import { useState } from "react";
import { cn } from "@soroi/ui";
import { notoAnimates, notoUrl } from "~/features/emojis/noto";

// A standard emoji as a Noto image. It moves while the pointer is on it (or while `play` is set),
// unless the person asked for less motion. Shows the character when Noto has no image for it.
// The hidden character keeps copy and paste and screen readers working.
export function NotoEmoji({
  emoji,
  className,
  play,
}: {
  emoji: string;
  className: string;
  play?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [missing, setMissing] = useState(false);
  if (missing)
    return <span className="inline-block leading-none">{emoji}</span>;
  const moving = (play ?? hover) && notoAnimates(emoji) && !prefersLessMotion();
  return (
    <>
      <img
        src={notoUrl(emoji, moving)}
        alt=""
        aria-hidden
        loading="lazy"
        draggable={false}
        onMouseEnter={play === undefined ? () => setHover(true) : undefined}
        onMouseLeave={play === undefined ? () => setHover(false) : undefined}
        onError={() => setMissing(true)}
        className={cn("inline-block object-contain align-middle", className)}
      />
      <span className="sr-only">{emoji}</span>
    </>
  );
}

function prefersLessMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
