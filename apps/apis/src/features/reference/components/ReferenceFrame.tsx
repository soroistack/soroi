import type { ReactNode } from "react";
import type { Outline } from "~/features/api-doc/outline";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { Menu, X } from "lucide-react";
import { ReferenceNav } from "~/features/reference/components/ReferenceNav";

// The menu of an API next to one of its pages. A phone opens the menu from the bar on top.
export function ReferenceFrame({
  base,
  outline,
  top,
  children,
}: {
  base: ReferenceBase;
  outline: Outline;
  top?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const Icon = open ? X : Menu;
  return (
    <div
      data-reference
      className="mx-auto w-full max-w-screen-2xl lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="bg-canvas sticky top-14 z-20 flex h-12 w-full cursor-pointer items-center gap-3 px-4 text-sm font-medium lg:hidden"
      >
        <Icon className="text-fg-muted size-4" />
        Endpoints and guides
      </button>
      <aside
        className={cn(
          "bg-canvas overflow-y-auto overscroll-contain lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)]",
          open
            ? "max-lg:fixed max-lg:inset-x-0 max-lg:top-26 max-lg:bottom-0 max-lg:z-20"
            : "max-lg:hidden",
        )}
      >
        <ReferenceNav
          base={base}
          outline={outline}
          top={top}
          onNavigate={() => setOpen(false)}
        />
      </aside>
      <main className="min-w-0 px-4 pt-6 pb-24 sm:px-8 lg:px-12 lg:pt-10">
        {children}
      </main>
    </div>
  );
}
