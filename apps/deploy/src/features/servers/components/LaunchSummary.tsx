import type { ReactNode } from "react";
import { Clock, Rocket } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { formatCents } from "~/features/billing/format-money";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";
import { duration, ease } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

interface LaunchSummaryProps {
  rows: { label: string; value: ReactNode }[];
  lines: { label: string; monthlyCents: number }[];
  hourlyMillicents: number;
  // Why Launch is disabled. Null when the form is complete.
  blocker: string | null;
  launching: boolean;
  // Set when the type is out of stock: the button queues the launch and this hint explains it.
  queueHint?: string | null;
  onLaunch: () => void;
}

export function LaunchSummary({
  rows,
  lines,
  hourlyMillicents,
  blocker,
  launching,
  queueHint = null,
  onLaunch,
}: LaunchSummaryProps) {
  const total = lines.reduce((sum, line) => sum + line.monthlyCents, 0);

  return (
    <GlassPanel brackets className="flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-1">
        <span className="text-fg-subtle text-xs">Per month, excl. VAT</span>
        <span className="font-display text-fg text-[2.25rem] leading-none font-medium tracking-tight">
          <NumberTicker
            value={total / 100}
            format={(value) => formatCents(Math.round(value * 100))}
            className="font-display"
          />
        </span>
        <span className="text-fg-subtle font-mono text-xs tabular-nums">
          about {formatCents(Math.ceil(hourlyMillicents / 1000))}/h, billed
          hourly, capped monthly
        </span>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt className="text-fg-subtle">{row.label}</dt>
            <dd className="text-fg min-w-0 truncate text-right">{row.value}</dd>
          </div>
        ))}
      </dl>
      <dl className="border-line flex flex-col gap-1.5 border-t pt-4 text-sm">
        <AnimatePresence initial={false}>
          {lines.map((line) => (
            <motion.div
              key={line.label}
              layout="position"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: duration.fast } }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="flex justify-between gap-4"
            >
              <dt className="text-fg-muted">{line.label}</dt>
              <dd className="text-fg font-mono tabular-nums">
                {formatCents(line.monthlyCents)}
              </dd>
            </motion.div>
          ))}
        </AnimatePresence>
      </dl>
      <div className="flex flex-col gap-2">
        <Button
          variant="primary"
          size="lg"
          disabled={blocker !== null}
          loading={launching}
          onClick={onLaunch}
        >
          {queueHint === null ? (
            <>
              <Rocket />
              Launch server
            </>
          ) : (
            <>
              <Clock />
              Queue launch
            </>
          )}
        </Button>
        <p
          className="text-fg-subtle min-h-5 text-center text-xs"
          aria-live="polite"
        >
          {blocker ??
            queueHint ??
            "You review the exact plan before anything runs."}
        </p>
      </div>
    </GlassPanel>
  );
}
