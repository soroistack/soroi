import type { ReactNode } from "react";

export function BotSteps({ children }: { children: ReactNode }) {
  return (
    <ul className="text-fg-muted text-caption flex list-disc flex-col gap-1 pl-4">
      {children}
    </ul>
  );
}
