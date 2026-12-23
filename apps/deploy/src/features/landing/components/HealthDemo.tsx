import type { Answer } from "~/features/landing/health-script";
import { useEffect, useState } from "react";
import { DeployLogLine } from "~/features/apps/components/DeployLogLine";
import { VersionCard } from "~/features/landing/components/VersionCard";
import { ANSWERS, healthLines, passes } from "~/features/landing/health-script";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";

const LINE_MS = 650;

// The visitor picks what the new version answers. The check runs like on the server.
export function HealthDemo() {
  const [run, setRun] = useState<{
    answer: Answer;
    live: number;
    next: number;
    shown: number;
  }>({ answer: "500", live: 42, next: 43, shown: 4 });
  const lines = healthLines(run.answer);
  const done = run.shown >= lines.length;
  const ok = passes(run.answer);
  const switched = ok && run.shown >= 2;

  // effect: the log prints one line at a time, on a timer.
  useEffect(() => {
    if (done) return;
    const timer = setTimeout(
      () => setRun((now) => ({ ...now, shown: now.shown + 1 })),
      LINE_MS,
    );
    return () => clearTimeout(timer);
  }, [done, run.shown]);

  function push(answer: Answer) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRun({
      answer,
      live: done && ok ? run.next : run.live,
      next: done ? run.next + 1 : run.next,
      shown: still ? healthLines(answer).length : 1,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup
        label="What the new version answers"
        id="landing-answer"
        choices={ANSWERS}
        value={run.answer}
        onChange={push}
      />
      <div className="grid grid-cols-2 gap-3">
        <VersionCard
          number={run.live}
          title="The old version"
          dot={switched ? (done ? "off" : "stopping") : "running"}
          label={
            switched
              ? done
                ? "Kept for a rollback"
                : "Stopping"
              : "Serves visitors"
          }
          answer={switched ? undefined : "200"}
          className="bg-raised/60 h-36"
        />
        <VersionCard
          number={run.next}
          title="Your push"
          dot={switched ? "running" : done ? "error" : "starting"}
          label={
            switched ? "Serves visitors" : done ? "Failed" : "Health check"
          }
          answer={run.answer === "none" ? "…" : run.answer}
          className="bg-raised/60 h-36"
        />
      </div>
      <ol
        aria-live="polite"
        className="bg-canvas rounded-control min-h-32 py-2.5 font-mono text-xs leading-5"
      >
        {lines.slice(0, run.shown).map((line, index) => (
          <DeployLogLine key={`${run.next}-${index}`} line={line} />
        ))}
      </ol>
    </div>
  );
}
