import type { ReactNode } from "react";
import { useContext } from "react";
import { cn } from "@soroi/ui";
import { LOCALES } from "~/features/landing/demo-project";
import { SectionLanguage } from "~/features/landing/section-language";

// A section looks like a row of the sheet: its key on the left, and its languages to read it in.
export function KeySheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { sheetKey, locale, onPick } = useContext(SectionLanguage);
  return (
    <div
      data-reading={locale}
      lang={locale}
      className="tr-sheet rounded-panel bg-surface shadow-menu"
    >
      <div className="tr-strip rounded-t-panel flex min-h-12 items-center justify-between gap-4 pr-1.5 pl-5 sm:pr-3 sm:pl-12">
        <p className="text-caption text-fg-muted min-w-0 truncate font-mono">
          {sheetKey}
        </p>
        {onPick ? (
          <div className="flex gap-1" role="group" aria-label="Read it in">
            {LOCALES.map(({ code, name }) => (
              <button
                key={code}
                type="button"
                aria-label={name}
                aria-pressed={code === locale}
                onClick={() => onPick(code)}
                className={cn(
                  "text-caption rounded-control flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 px-3 transition-colors duration-150 sm:h-9",
                  code === locale
                    ? "bg-accent/15 text-accent font-medium"
                    : "text-fg-muted hover:bg-raised hover:text-fg",
                )}
              >
                <span className="font-mono uppercase">{code}</span>
                <span className="max-sm:hidden">{name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className={className}>{children}</div>
    </div>
  );
}
