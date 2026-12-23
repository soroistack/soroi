import type { ReactNode } from "react";

// One message of the script. Its room is there from the start, so nothing moves when it comes.
export function HeroLine({
  shown,
  children,
}: {
  shown: boolean;
  children: ReactNode;
}) {
  return (
    <div data-shown={shown || undefined} className="chat-line">
      {children}
    </div>
  );
}
