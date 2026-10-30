import type { StepStatus } from "~/features/landing/components/DemoStepRow";
import type { DemoState } from "~/features/landing/demo-state";
import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { formatCents } from "~/features/billing/format-money";
import { DemoStepRow } from "~/features/landing/components/DemoStepRow";
import { launchPromptPath } from "~/features/landing/prompt-handoff";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

const formatEuros = (euros: number) => formatCents(Math.round(euros * 100));

function stepStatus(state: DemoState, index: number): StepStatus {
  if (index < state.done) return "done";
  if (state.running === index) return "running";
  return "planned";
}

function announcement(state: DemoState) {
  const { plan } = state;
  if (!plan) return "";
  if (state.phase === "planning") return "Orbit is planning.";
  if (state.phase === "live")
    return `${plan.appName} is live at ${plan.liveUrl}.`;
  if (state.phase === "launching") return `Launching ${plan.appName}.`;
  if (state.ready)
    return `Plan ready: ${plan.steps.length} steps, ${formatCents(plan.monthlyCents)} a month.`;
  return "";
}

export function DemoPanel({
  state,
  onLaunch,
  onReset,
}: {
  state: DemoState;
  onLaunch: () => void;
  onReset: () => void;
}) {
  const { plan } = state;
  if (!plan) return null;
  const remaining = plan.steps.length - state.done;
  const total = formatCents(plan.monthlyCents);

  return (
    <div className="border-line flex flex-col gap-1 border-t px-4 pt-4 pb-5 sm:px-6">
      <p aria-live="polite" className="sr-only">
        {announcement(state)}
      </p>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <p className="flex items-center gap-2.5 text-sm">
          <span
            aria-hidden
            className={cn(
              "size-2 rounded-full",
              state.phase === "planning" && "bg-plasma status-breathe",
              state.phase === "planned" && "bg-plasma",
              state.phase === "launching" && "bg-flare status-pulse-fast",
              state.phase === "live" &&
                "bg-ion shadow-[0_0_8px_var(--color-ion)]",
            )}
          />
          <span
            className={cn(
              state.phase === "live" ? "text-ion" : "text-fg-muted",
            )}
          >
            {state.phase === "planning"
              ? "Orbit is planning…"
              : state.phase === "launching"
                ? `Launching ${plan.appName}`
                : state.phase === "live"
                  ? "Live"
                  : `Plan for ${plan.appName}`}
          </span>
        </p>
        {state.phase === "launching" || state.phase === "live" ? (
          <span
            aria-hidden
            className={cn(
              "font-mono text-sm tabular-nums",
              state.phase === "live" ? "text-ion" : "text-flare",
            )}
          >
            {state.phase === "live" ? "T−0" : `T−${remaining}`}
          </span>
        ) : null}
      </div>

      {state.phase === "planning" ? (
        <div className="bg-line relative mt-2 h-px overflow-hidden">
          <span className="progress-beam bg-plasma absolute inset-y-0 left-0 w-1/3" />
        </div>
      ) : null}

      <ol className="divide-line divide-y">
        {plan.steps.slice(0, state.shown).map((step, index) => (
          <DemoStepRow
            key={step.id}
            step={step}
            status={stepStatus(state, index)}
          />
        ))}
      </ol>

      {state.priceShown && plan.notes.length > 0 ? (
        <ul className="text-fg-muted flex flex-col gap-1.5 pb-2 text-sm">
          {plan.notes.map((note) => (
            <li key={note} className="flex gap-2">
              <Info
                aria-hidden
                className="text-fg-subtle mt-0.5 size-4 shrink-0"
              />
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      {state.priceShown ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: duration.base }}
          className="border-line-strong flex items-baseline justify-between gap-3 border-t pt-3"
        >
          <span className="flex flex-col">
            <span className="text-fg text-sm font-medium">Monthly total</span>
            <span className="text-fg-subtle text-xs">
              Example prices, excluding VAT
            </span>
          </span>
          <span className="text-fg font-mono text-xl tabular-nums">
            <NumberTicker
              value={plan.monthlyCents / 100}
              from={0}
              format={formatEuros}
              className="text-fg"
            />
            <span className="text-fg-subtle text-sm">/mo</span>
          </span>
        </motion.div>
      ) : null}

      <AnimatePresence initial={false} mode="wait">
        {state.phase === "planned" && state.ready ? (
          <motion.div
            key="launch"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: duration.fast } }}
            transition={{ duration: duration.slow, ease: ease.out }}
            className="flex flex-wrap items-center gap-3 pt-4"
          >
            <Button variant="primary" size="lg" onClick={onLaunch}>
              Launch for {total}/mo
            </Button>
            <span className="text-fg-subtle text-sm">
              Demo. Nothing is created or charged.
            </span>
          </motion.div>
        ) : null}
        {state.phase === "live" ? (
          <motion.div
            key="live"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: duration.slow, ease: ease.out }}
            className="flex flex-col gap-4 pt-4"
          >
            <p className="text-fg text-base sm:text-lg">
              <span className="font-medium">{plan.appName}</span> is live at{" "}
              <span className="text-ion font-mono break-all">
                {plan.liveUrl}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/sign-up"
                search={{ redirect: launchPromptPath(state.prompt) }}
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                Sign up and launch it for real
              </Link>
              <Button variant="ghost" size="lg" onClick={onReset}>
                Try another app
              </Button>
            </div>
            <p className="text-fg-subtle text-sm">
              Your request comes with you. After sign-up, Orbit opens it so you
              can check the plan and approve it.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
