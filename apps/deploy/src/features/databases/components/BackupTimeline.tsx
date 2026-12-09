import type { KeyboardEvent } from "react";
import type {
  RecoverableWindow,
  TimelineBackup,
  TimelineSpan,
} from "~/features/databases/backup-timeline";
import { motion } from "motion/react";
import {
  clampToWindow,
  dayTicks,
  fractionOf,
} from "~/features/databases/backup-timeline";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { duration, ease, staggerDelay } from "~/ui/motion-presets";

interface BackupTimelineProps {
  backups: readonly TimelineBackup[];
  window: RecoverableWindow;
  span: TimelineSpan;
  // The chosen moment, inside the window.
  value: number;
  onChange: (time: number) => void;
  // The backup a restore to `value` starts from, highlighted on the bar.
  activeLabel: string | null;
}

const HOUR = 3_600_000;

function percent(fraction: number) {
  return `${(fraction * 100).toFixed(3)}%`;
}

// The recoverable window as a bar. Full backups are tall ticks, differential ones short.
// Drag, click or use the arrow keys to pick a moment. An invisible native range input over the
// bar turns pointer positions into times, so nothing here measures the page.
export function BackupTimeline({
  backups,
  window,
  span,
  value,
  onChange,
  activeLabel,
}: BackupTimelineProps) {
  const format = useFormat();
  const t = useT();
  const windowStart = fractionOf(Date.parse(window.earliest), span);
  const windowEnd = fractionOf(Date.parse(window.latest), span);
  const selected = fractionOf(value, span);

  // Arrow keys move an hour, with Shift a day. The input's own step is a minute.
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const step = event.shiftKey ? 24 * HOUR : HOUR;
    const moves: Record<string, number> = {
      ArrowLeft: value - step,
      ArrowDown: value - step,
      ArrowRight: value + step,
      ArrowUp: value + step,
      Home: Date.parse(window.earliest),
      End: Date.parse(window.latest),
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(clampToWindow(next, window));
  }

  return (
    <div className="px-3 pt-8 pb-1">
      <div className="has-focus-visible:outline-ion rounded-chip relative h-14 select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-4">
        <div className="bg-raised absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full" />
        <motion.div
          aria-hidden
          className="bg-ion/30 absolute top-1/2 h-2 origin-left -translate-y-1/2 rounded-full shadow-[0_0_14px_-4px_var(--color-ion)]"
          style={{
            left: percent(windowStart),
            width: percent(windowEnd - windowStart),
          }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: duration.slow, ease: ease.out }}
        />
        {backups.map((backup, index) => {
          const full = backup.type === "full";
          const active = backup.label === activeLabel;
          return (
            <motion.span
              key={backup.label}
              aria-hidden
              className={cn(
                "absolute top-1/2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
                full ? "h-9" : "h-5",
                backup.error ? "bg-danger" : full ? "bg-ion" : "bg-flare",
                active && "shadow-[0_0_10px_var(--color-ion)]",
              )}
              style={{
                left: percent(fractionOf(Date.parse(backup.stoppedAt), span)),
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: active ? 1 : 0.75 }}
              transition={{
                delay: staggerDelay(index),
                duration: duration.base,
              }}
            />
          );
        })}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0"
          style={{ left: percent(selected) }}
        >
          <div className="bg-fg absolute -top-1 bottom-0 left-0 w-px -translate-x-1/2" />
          <div className="border-fg bg-canvas absolute top-1/2 left-0 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-[0_0_12px_var(--color-ion)]" />
          <div
            className="bg-surface-solid border-line-strong text-fg rounded-chip absolute -top-7 left-0 border px-1.5 py-0.5 font-mono text-[0.6875rem] whitespace-nowrap"
            style={{ transform: `translateX(-${selected * 100}%)` }}
          >
            {format.moment(value)}
          </div>
        </div>
        <input
          type="range"
          aria-label={t("databases.backupTimeline.pointInTimeTo")}
          aria-valuetext={format.moment(value)}
          min={span.start}
          max={span.end}
          step={60_000}
          value={value}
          onChange={(event) =>
            onChange(clampToWindow(Number(event.target.value), window))
          }
          onKeyDown={onKeyDown}
          className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:w-px [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
        />
      </div>
      <div aria-hidden className="relative mt-1 h-5">
        {dayTicks(span).map((tick) => (
          <span
            key={tick}
            className="text-fg-subtle absolute -translate-x-1/2 font-mono text-[0.6875rem] whitespace-nowrap"
            style={{ left: percent(fractionOf(tick, span)) }}
          >
            {format.day(tick)}
          </span>
        ))}
      </div>
    </div>
  );
}
