import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// The back of an open envelope.
export function EnvelopeSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative">
      <div className="send-flap" />
      <div className={cn("send-envelope-back", className)}>{children}</div>
    </div>
  );
}
