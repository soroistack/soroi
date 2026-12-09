import type { LinkProps } from "@tanstack/react-router";
import type { AppCardState } from "~/features/home/components/stack-health";
import { Link } from "@tanstack/react-router";
import { useT } from "~/features/i18n/use-t";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { cn } from "~/ui/class-names";

const STATES = {
  live: {
    dot: "bg-ion shadow-[0_0_6px_var(--color-ion)]",
    label: "home.stackAppChip.live",
  },
  deploying: {
    dot: "bg-flare status-pulse-fast",
    label: "home.stackAppChip.deploying",
  },
  deployFailed: {
    dot: "bg-danger shadow-[0_0_6px_var(--color-danger)]",
    label: "home.stackAppChip.deployFailed",
  },
  failed: {
    dot: "bg-danger shadow-[0_0_6px_var(--color-danger)]",
    label: "home.stackAppChip.down",
  },
  idle: { dot: "border-fg-subtle border", label: "home.stackAppChip.stopped" },
} as const;

const STATE_TEXT = {
  deploying: "text-flare",
  deployFailed: "text-danger",
  failed: "text-danger",
  idle: "text-fg-subtle",
} as const;

interface StackAppChipProps {
  name: string;
  state: AppCardState;
  memoryBytes: number | null;
  link: LinkProps;
}

// A live app shows its memory. Any other state shows in words, so color never carries it alone.
export function StackAppChip({
  name,
  state,
  memoryBytes,
  link,
}: StackAppChipProps) {
  const t = useT();
  const view = STATES[state];
  return (
    <Link
      {...link}
      aria-label={t("home.stackAppChip.aria", { name, state: t(view.label) })}
      className={cn(
        "rounded-control border-line bg-raised/60 hover:border-line-strong hover:bg-raised relative inline-flex h-8 items-center gap-2 overflow-hidden border px-2.5 text-sm transition-colors",
        (state === "failed" || state === "deployFailed") &&
          "border-danger/50 bg-danger/10",
        state === "deploying" && "border-flare/40",
      )}
    >
      {state === "deploying" ? (
        <span
          aria-hidden
          className="bg-flare/15 progress-beam absolute inset-y-0 left-0 w-1/3"
        />
      ) : null}
      <span
        aria-hidden
        className={cn("relative size-2 shrink-0 rounded-full", view.dot)}
      />
      <span className="text-fg relative truncate">{name}</span>
      {state === "live" ? (
        memoryBytes === null ? null : (
          <span className="text-fg-subtle relative font-mono text-xs tabular-nums">
            {formatBytes(memoryBytes)}
          </span>
        )
      ) : (
        <span className={cn("relative text-xs", STATE_TEXT[state])}>
          {t(view.label)}
        </span>
      )}
    </Link>
  );
}
