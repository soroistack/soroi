import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A section looks like a tile in a call. The name of the person it is about goes inside, as a PersonTag.
export function TileSheet({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("meet-sheet rounded-panel bg-surface relative", className)}
      {...props}
    />
  );
}
