import { useEffect, useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { useNow } from "~/features/clock/components/use-now";
import { formatClock } from "~/features/clock/duration";

// A timer that has run since the visitor opened the page.
export function FirstEntry({ signInHref }: { signInHref: string }) {
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const now = useNow(true);
  useEffect(() => setOpenedAt(Date.now()), []);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <span
        className={cn(
          inputClasses,
          "flex h-14 items-center text-base sm:flex-1",
        )}
      >
        Reading about Soroi Time
      </span>
      <div className="flex items-center gap-4">
        <span
          role="timer"
          className="text-accent w-28 font-mono text-2xl tabular-nums sm:text-right"
        >
          {formatClock(openedAt === null ? 0 : now - openedAt)}
        </span>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink ml-auto inline-flex h-14 items-center px-8 text-base font-semibold transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
      </div>
    </div>
  );
}
