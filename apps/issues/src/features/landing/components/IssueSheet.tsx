import type { ReactNode } from "react";
import type { StateKind } from "~/features/workspaces/workspaces";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { defaultStates } from "~/features/workspaces/workspaces";
import { panel } from "~/ui/panel";

const toneOf = (kind: StateKind) =>
  defaultStates.find((s) => s.kind === kind)?.tone ?? "gray";

// A section that looks like an issue card. Its status follows the reader: open, in progress
// while it is on the screen, done after its end.
export function IssueSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const start = useRef<HTMLSpanElement>(null);
  const end = useRef<HTMLSpanElement>(null);
  const [kind, setKind] = useState<StateKind>("unstarted");

  // effect: the scroll position is known only to the browser.
  useEffect(() => {
    if (!start.current || !end.current) return;
    const view = new IntersectionObserver(
      (entries) => {
        const seen = entries
          .filter((e) => e.isIntersecting || e.boundingClientRect.top < 0)
          .map((e) => e.target);
        if (end.current && seen.includes(end.current)) setKind("completed");
        else if (seen.length > 0)
          setKind((old) => (old === "completed" ? old : "started"));
      },
      { rootMargin: "0px 0px -35% 0px" },
    );
    view.observe(start.current);
    view.observe(end.current);
    return () => view.disconnect();
  }, []);

  return (
    <div className={cn(panel, "shadow-lift relative", className)}>
      <span ref={start} className="absolute top-0" />
      <span
        key={kind}
        className="issues-arrive absolute top-5 right-5 sm:top-7 sm:right-7"
      >
        <StateIcon kind={kind} tone={toneOf(kind)} className="size-6" />
      </span>
      {children}
      <span ref={end} className="absolute bottom-0" />
    </div>
  );
}
