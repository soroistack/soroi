import type { ReactNode } from "react";
import { cn } from "@soroi/ui";
import { CornerUpLeft } from "lucide-react";
import { Sheet } from "~/ui/Sheet";

// One section of the landing page, as a page of Notes. The line with the link to the next page
// stays last, so its thread leaves the sheet without crossing anything.
export function TrailPage({
  id,
  title,
  text,
  next,
  from,
  side,
  children,
}: {
  id: string;
  title: string;
  text: string;
  next: ReactNode;
  from: { id: string; title: string };
  side: "left" | "right";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-sheet={id}
      className={cn(
        "relative w-full max-w-6xl scroll-mt-10",
        side === "right" && "self-end",
      )}
    >
      <Sheet className="trail-page px-5 pt-10 pb-10 sm:px-12 sm:pt-14 sm:pb-12">
        <div className="flex flex-col gap-6">
          <h2 className="trail-heading font-display pr-8 font-medium">
            {title}
          </h2>
          <p className="text-fg-muted text-lg leading-8">{text}</p>
        </div>
        <div className="trail-demo min-w-0">
          {children}
          <a
            href={`#${from.id}`}
            className="text-fg-subtle hover:text-accent mt-4 flex min-h-11 w-fit items-center gap-2 text-sm font-medium transition-colors duration-150 lg:-mb-6"
          >
            <CornerUpLeft className="text-accent size-4" />
            Linked from {from.title}
          </a>
        </div>
        <p className="text-fg-muted text-lg leading-8">{next}</p>
      </Sheet>
    </section>
  );
}
