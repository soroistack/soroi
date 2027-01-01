import type { ComponentType, ReactNode } from "react";
import { CornerUpLeft } from "lucide-react";

import { cn } from "../../class-names";

// One section of a Trail landing page. The line with the link to the next section stays last,
// so its thread leaves the sheet without crossing anything.
export function TrailPage({
  id,
  title,
  text,
  next,
  back,
  side,
  sheet: Sheet,
  children,
}: {
  id: string;
  title: string;
  text: ReactNode;
  next: ReactNode;
  back: { id: string; label: string };
  side: "left" | "right";
  // The app's own surface, e.g. the paper with a folded corner in Notes.
  sheet: ComponentType<{ className?: string; children?: ReactNode }>;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-sheet={id}
      className={cn("relative w-full max-w-6xl scroll-mt-10", side === "right" && "self-end")}
    >
      <Sheet className="trail-page px-5 pt-10 pb-10 sm:px-12 sm:pt-14 sm:pb-12">
        <div className="flex flex-col gap-6">
          <h2 className="trail-heading font-display pr-8 font-medium">{title}</h2>
          <p className="text-fg-muted text-lg leading-8">{text}</p>
        </div>
        <div className="trail-demo min-w-0">
          {children}
          <a
            href={`#${back.id}`}
            className="text-fg-subtle hover:text-accent mt-4 flex min-h-11 w-fit items-center gap-2 text-sm font-medium transition-colors duration-150 lg:-mb-6"
          >
            <CornerUpLeft className="text-accent size-4" />
            {back.label}
          </a>
        </div>
        <p className="text-fg-muted text-lg leading-8">{next}</p>
      </Sheet>
    </section>
  );
}
