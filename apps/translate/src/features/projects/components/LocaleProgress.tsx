import { cn } from "~/ui/class-names";

interface LocaleProgressProps {
  locales: { code: string; name: string }[];
  keys: number;
  filled: Record<string, number>;
}

// How many keys have a live text in each language.
export function LocaleProgress({ locales, keys, filled }: LocaleProgressProps) {
  return (
    <ul className="flex flex-col gap-1.5">
      {locales.map((locale) => {
        const count = filled[locale.code] ?? 0;
        const percent = keys === 0 ? 100 : Math.floor((count / keys) * 100);
        return (
          <li
            key={locale.code}
            className="text-caption grid grid-cols-[2.5rem_1fr_3rem] items-center gap-3"
          >
            <span className="text-fg-muted font-mono uppercase">
              {locale.code}
            </span>
            <span className="bg-raised h-1.5 overflow-hidden rounded-full">
              <span
                className={cn(
                  "block h-full rounded-full",
                  percent === 100 ? "bg-accent" : "bg-fg-subtle",
                )}
                style={{ width: `${percent}%` }}
              />
            </span>
            <span className="text-fg-subtle text-right font-mono tabular-nums">
              {percent}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
