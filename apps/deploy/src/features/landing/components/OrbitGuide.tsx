import type { ReactNode } from "react";
import { cssVars } from "~/features/landing/css-vars";

// A dot on a spinning ring with a small label. The zero-size box sits on the dot and turns back
// at the ring's speed around that point, so the label stays upright and follows the dot.
export function OrbitGuide({
  className,
  spin,
  counter,
  label,
  children,
}: {
  className: string;
  spin: string;
  counter: "orbit-spin" | "orbit-spin-reverse";
  label: string;
  children: ReactNode;
}) {
  return (
    <span className={`absolute size-0 ${className}`}>
      <span
        className={`${counter} absolute size-0`}
        style={cssVars({ "--spin": spin })}
      >
        <span className="absolute top-0 left-0 flex -translate-x-1/2 -translate-y-1/2">
          {children}
        </span>
        <span className="text-fg-subtle absolute top-0 left-2 hidden -translate-y-1/2 items-center gap-1.5 font-mono text-xs whitespace-nowrap lg:flex">
          <span className="bg-line-strong h-px w-3" />
          {label}
        </span>
      </span>
    </span>
  );
}
