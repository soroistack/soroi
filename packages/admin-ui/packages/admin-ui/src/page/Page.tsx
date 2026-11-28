import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface PageProps {
  children: ReactNode;
  // "full" uses the whole screen width. "narrow" suits a single form.
  width?: "full" | "narrow";
  className?: string;
}

export function Page({ children, width = "full", className }: PageProps) {
  return (
    <main
      className={cn(
        "flex w-full min-w-0 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-7 xl:px-10",
        width === "narrow" && "max-w-5xl",
        className,
      )}
    >
      {children}
    </main>
  );
}
