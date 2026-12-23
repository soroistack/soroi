import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section that looks like one long message: the avatar on the left, the reactions on the lower edge.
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
