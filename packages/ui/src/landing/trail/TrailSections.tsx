import type { ReactNode } from "react";
import { useRef } from "react";

import { TrailThreads } from "./TrailThreads";

// The sections under the hero. Every TrailLink inside gets a thread to the section it names.
export function TrailSections({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root} className="relative flex flex-col gap-28 px-4 pt-28 sm:gap-36 sm:px-8 sm:pt-44">
      {children}
      <TrailThreads root={root} />
    </div>
  );
}
