import type { ComponentProps, ReactNode } from "react";
import { cn } from "@soroi/ui";
import { NameTag } from "~/features/room/components/NameTag";
import { initialsOf } from "~/features/room/participant";

// How a person or a shared screen looks in a call. Without LiveKit, so the landing page uses it too.
export function TileView({
  video,
  className,
  style,
  ...tag
}: ComponentProps<typeof NameTag> & {
  video?: ReactNode;
  className?: string;
  style?: ComponentProps<"div">["style"];
}) {
  const { name, sharing, speaking } = tag;
  return (
    <div
      className={cn(
        "rounded-panel relative grid min-h-0 place-items-center overflow-hidden transition-colors",
        speaking && !sharing ? "bg-raised" : "bg-surface",
        className,
      )}
      style={style}
      data-testid="participant-tile"
      data-name={name}
    >
      {video ?? (
        <span
          aria-hidden
          className={cn(
            "font-display grid size-16 place-items-center rounded-full text-xl font-medium transition-colors",
            speaking ? "bg-accent text-accent-ink" : "bg-raised text-fg-muted",
          )}
        >
          {initialsOf(name)}
        </span>
      )}
      <NameTag {...tag} />
    </div>
  );
}
