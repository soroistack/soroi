import type { JobState } from "~/features/pipelines/pipelines";
import { useRef, useState } from "react";
import { useFrames } from "@soroi/ui";
import { StateBadge } from "~/features/pipelines/components/StateBadge";
import { Button } from "~/ui/Button";
import { panel } from "~/ui/panel";

type Code = "good" | "broken";

const CODES: { id: Code; label: string }[] = [
  { id: "good", label: "Close at 22" },
  { id: "broken", label: "Close at 25" },
];

const LOGS: Record<Code, string[]> = {
  good: [
    "$ npm test",
    "opens at 12 on Sundays",
    "closes before midnight",
    "2 passed",
  ],
  broken: [
    "$ npm test",
    "opens at 12 on Sundays",
    "closes before midnight: 25 is not an hour",
    "1 passed, 1 failed",
  ],
};

interface Step {
  ms: number;
  build: JobState;
  test: JobState;
  lines: number;
}

const DONE: Step = { ms: 0, build: "success", test: "success", lines: 4 };

const STEPS: Step[] = [
  { ms: 1200, build: "running", test: "created", lines: 0 },
  { ms: 700, build: "success", test: "running", lines: 1 },
  { ms: 500, build: "success", test: "running", lines: 2 },
  { ms: 700, build: "success", test: "running", lines: 3 },
  DONE,
];

const FILE = `build:
  stage: build
  script: npm ci
test:
  stage: test
  script: npm test`;

export function PipelineDemo() {
  const stage = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState<Code>("good");
  const film = useFrames({
    frames: STEPS,
    still: STEPS.length - 1,
    loop: false,
    stage,
  });
  const step = STEPS[film.index] ?? DONE;
  const failed = code === "broken" && step.test === "success";
  const jobs: { name: string; state: JobState }[] = [
    { name: "build", state: step.build },
    { name: "test", state: failed ? "failed" : step.test },
  ];

  function push(next: Code) {
    setCode(next);
    film.playFrom(0);
  }

  return (
    <div ref={stage} className="flex flex-col gap-4">
      <div className={`${panel} overflow-hidden`}>
        <p className="bg-raised/40 px-4 py-2.5 font-mono text-xs">
          .plaingit-ci.yml
        </p>
        <pre className="overflow-x-auto px-4 py-3 font-mono text-xs leading-6">
          {FILE}
        </pre>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-fg-muted mr-1">Push</span>
        {CODES.map(({ id, label }) => (
          <Button
            key={id}
            aria-pressed={code === id}
            onClick={() => push(id)}
            className={code === id ? "border-accent" : ""}
          >
            {label}
          </Button>
        ))}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {jobs.map((job) => (
          <li
            key={job.name}
            className={`${panel} flex h-12 items-center justify-between px-4 font-medium`}
          >
            {job.name}
            <StateBadge state={job.state} />
          </li>
        ))}
      </ul>
      <p
        aria-live="polite"
        className="rounded-panel bg-term text-term-fg flex min-h-38 flex-col px-5 py-4 font-mono text-xs leading-7"
      >
        {LOGS[code].slice(0, step.lines).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
    </div>
  );
}
