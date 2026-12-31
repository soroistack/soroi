import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// The letter from the envelope: plain paper with sharp corners.
export function LetterSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("send-letter", className)}>{children}</div>;
}
