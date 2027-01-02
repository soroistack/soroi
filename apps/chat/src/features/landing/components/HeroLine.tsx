import type { ReactNode } from "react";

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
