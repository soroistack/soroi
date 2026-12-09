import { useId, useState, useSyncExternalStore } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMatch } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import {
  readAdvancedOpen,
  subscribeAdvancedOpen,
  writeAdvancedOpen,
} from "~/features/shell/advanced-nav-state";
import { NavLink } from "~/features/shell/components/NavLink";
import { isNavItemActive, navItemsIn } from "~/features/shell/nav-items";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";

const ALL_ADVANCED_ITEMS = navItemsIn("advanced");

interface AdvancedNavGroupProps {
  pathname: string;
  onNavigate?: () => void;
}

// Hetzner-level building blocks, collapsed by default. The open state is remembered per user.
export function AdvancedNavGroup({
  pathname,
  onNavigate,
}: AdvancedNavGroupProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data: buckets } = useSuspenseQuery(
    trpc.buckets.access.queryOptions(),
  );
  const advancedItems = ALL_ADVANCED_ITEMS.filter(
    (item) => !item.bucketsOnly || buckets.allowed,
  );
  const viewerId = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user?.id,
  });
  const remembered = useSyncExternalStore(
    subscribeAdvancedOpen,
    () => readAdvancedOpen(viewerId ?? null),
    () => false,
  );
  // Set when storage is blocked, so the group still toggles on this page.
  const [fallback, setFallback] = useState<boolean | null>(null);
  const open = fallback ?? remembered;
  const listId = useId();
  const activeInside = advancedItems.some((item) =>
    isNavItemActive(item, pathname),
  );
  // An advanced page stays visible in the nav without changing the remembered choice.
  const shown = open || activeInside;

  function toggle() {
    const next = !shown;
    writeAdvancedOpen(viewerId ?? null, next);
    if (readAdvancedOpen(viewerId ?? null) !== next) setFallback(next);
  }

  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={listId}
        onClick={toggle}
        className="rounded-control text-fg-subtle hover:bg-raised/50 hover:text-fg-muted flex h-8 cursor-pointer items-center gap-2 px-3 text-xs transition-colors"
      >
        <ChevronRight
          className={cn(
            "size-3.5 transition-transform duration-200",
            shown && "rotate-90",
          )}
        />
        {t("shell.advancedNavGroup.advanced")}
      </button>
      <AnimatePresence initial={false}>
        {shown ? (
          <motion.div
            id={listId}
            key="advanced"
            initial={{ opacity: 0, y: -4 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: duration.base, ease: ease.out },
            }}
            exit={{
              opacity: 0,
              transition: { duration: duration.fast, ease: ease.in },
            }}
            className="flex flex-col gap-0.5"
          >
            {advancedItems.map((item) => (
              <NavLink
                key={item.to}
                item={item}
                active={isNavItemActive(item, pathname)}
                onNavigate={onNavigate}
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
