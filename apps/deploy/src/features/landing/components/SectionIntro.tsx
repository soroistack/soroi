import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

// The heading and the short intro that open each landing section.
export function SectionIntro({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex max-w-[44rem] flex-col gap-4", className)}>
      <h2
        id={id}
        className="font-display text-fg text-[1.625rem] leading-[1.1] font-medium tracking-tight sm:text-[2.25rem]"
      >
        {title}
      </h2>
      <div className="text-fg-muted flex flex-col gap-3 text-base sm:text-[1.0625rem]">
        {children}
      </div>
    </div>
  );
}
