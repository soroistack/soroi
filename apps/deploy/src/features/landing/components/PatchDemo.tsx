import type { ReactNode } from "react";
import type { FixState } from "~/features/patching/patching";
import { useEffect, useState } from "react";
import { FIX_STATE_VIEW } from "~/features/patching/components/fix-state-view";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";

const RESTART_MS = 1800;

const fixes = [
  {
    name: "Ubuntu",
    state: "patched",
    text: "Security updates go on by themselves, on every server.",
  },
  {
    name: "Node.js 22",
    state: "patched",
    text: "pood and saun were built again on the fixed version, with no downtime.",
  },
] as const;

export function PatchDemo() {
  const [step, setStep] = useState<"ready" | "applying" | "patched">("ready");

  // effect: the database restarts for a moment, on a timer.
  useEffect(() => {
    if (step !== "applying") return;
    const timer = setTimeout(() => setStep("patched"), RESTART_MS);
    return () => clearTimeout(timer);
  }, [step]);

  return (
    <div className="bg-raised/60 rounded-panel px-4 sm:px-6">
      <ul aria-live="polite">
        {fixes.map((fix) => (
          <PatchRow key={fix.name} {...fix} />
        ))}
        <PatchRow
          name="Postgres"
          state={step === "patched" ? "patched" : "ready"}
          text={
            step === "patched"
              ? "Runs the fixed version. It was away for a few seconds."
              : "The fix is out. It restarts the database, so you pick the moment."
          }
        >
          {step === "patched" ? null : (
            <Button
              size="sm"
              loading={step === "applying"}
              onClick={() => setStep("applying")}
            >
              Update now
            </Button>
          )}
        </PatchRow>
      </ul>
    </div>
  );
}

function PatchRow({
  name,
  state,
  text,
  children,
}: {
  name: string;
  state: FixState;
  text: string;
  children?: ReactNode;
}) {
  const view = FIX_STATE_VIEW[state];
  return (
    <li className="border-line flex min-h-24 items-start gap-3 border-b py-5 last:border-b-0">
      <span
        aria-hidden
        className={cn("mt-2 size-2 shrink-0 rounded-full", view.dot)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-medium">{name}</span>
          <span className={cn("text-sm", view.text)}>{view.label}</span>
        </span>
        <span className="text-fg-muted text-sm leading-relaxed">{text}</span>
      </span>
      {children}
    </li>
  );
}
