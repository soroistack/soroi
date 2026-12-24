import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section is a folder. Its tab stands where the thread from the section above arrives.
export function FolderSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="files-folder">
      <span aria-hidden className="files-tab" />
      <div className={cn("files-front rounded-panel", className)}>
        {children}
      </div>
    </div>
  );
}
