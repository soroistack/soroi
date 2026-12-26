import { cn } from "@soroi/ui";
import { MicOff } from "lucide-react";

export function NameTag({
  name,
  you,
  guest,
  micOff,
  sharing,
  speaking,
}: {
  name: string;
  you?: boolean;
  guest?: boolean;
  micOff?: boolean;
  sharing?: boolean;
  speaking?: boolean;
}) {
  return (
    <span
      className={cn(
        "text-caption rounded-chip absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 px-2 py-0.5 font-medium transition-colors",
        speaking && !sharing
          ? "bg-accent text-accent-ink"
          : "bg-canvas/80 text-fg",
      )}
    >
      {micOff && !sharing ? (
        <MicOff aria-label="Microphone off" className="size-3.5 shrink-0" />
      ) : null}
      <span className="truncate">
        {sharing ? `${name} is sharing` : name}
        {you ? " (you)" : ""}
      </span>
      {guest && !sharing ? <span className="opacity-70">Guest</span> : null}
    </span>
  );
}
