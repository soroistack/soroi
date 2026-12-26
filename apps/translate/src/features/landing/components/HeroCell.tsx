import type { ReactNode } from "react";
import type { DemoLocale } from "~/features/landing/demo-project";
import { cn } from "@soroi/ui";
import { cancelParts } from "~/features/landing/demo-project";

// One language of the row that changes. The number of hours is what the thread carries.
export function HeroCell({
  code,
  name,
  hours,
  editing,
  pending,
  stale,
  children,
}: {
  code: DemoLocale;
  name: string;
  hours: string;
  editing: boolean;
  pending: boolean;
  stale: boolean;
  children?: ReactNode;
}) {
  const [before, after] = cancelParts[code];
  return (
    <div className="tr-cell">
      <p className="text-caption text-fg-subtle flex items-center gap-1.5 lg:hidden">
        <span className="text-fg-muted font-mono uppercase">{code}</span>
        {name}
      </p>
      <p
        lang={code}
        className={cn(
          "text-lg leading-7 font-medium transition-colors duration-150 sm:text-xl sm:leading-8 lg:text-base xl:text-lg 2xl:text-xl",
          pending && "text-accent",
        )}
      >
        {before}
        <span
          data-hours
          data-editing={editing || undefined}
          data-stale={stale || undefined}
          data-new={hours === "48" || undefined}
          className="tr-hours"
        >
          {code === "en" ? (
            <span data-sheet="hub" className="tr-landing" />
          ) : null}
          {hours}
          {editing ? <span className="trail-caret" /> : null}
        </span>
        {after}
      </p>
      <p
        className={cn(
          "text-caption text-warn flex h-5 items-center gap-2 transition-opacity duration-200",
          !stale && "opacity-0",
        )}
      >
        <span className="border-warn size-1.5 shrink-0 rounded-full border" />
        May be out of sync
      </p>
      {children}
    </div>
  );
}
