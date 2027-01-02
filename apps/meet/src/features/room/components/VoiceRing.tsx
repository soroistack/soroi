import type { ReactNode } from "react";

// A circle behind a round element that grows with the voice. --voice comes from useVoiceLevel.
export function VoiceRing({ children }: { children: ReactNode }) {
  return (
    <span className="relative grid place-items-center">
      <span
        aria-hidden
        className="bg-accent/35 absolute inset-0 scale-[calc(1+var(--voice,0)*0.5)] rounded-full"
      />
      <span className="relative">{children}</span>
    </span>
  );
}
