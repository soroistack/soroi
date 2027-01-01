import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function MessageSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "chat-sheet rounded-panel bg-surface shadow-menu relative",
        className,
      )}
    >
      {children}
    </div>
  );
}
