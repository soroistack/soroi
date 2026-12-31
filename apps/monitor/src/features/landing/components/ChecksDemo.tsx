import type { CheckResult, CheckState } from "~/features/monitors/states";
import { useState } from "react";
import { Check, Timer, X } from "lucide-react";
import { nextState, RETRY_SECONDS } from "~/features/checks/next-state";
import { CheckPath } from "~/features/landing/components/CheckPath";
import { checkRow, onTheDay } from "~/features/landing/demo-bakery";
import { CheckList } from "~/features/monitors/components/CheckList";
import { StateMark } from "~/features/monitors/components/StateMark";
import { useZone } from "~/features/session/components/use-zone";
import { clock } from "~/features/time/format";
import { Button } from "~/ui/Button";

const SLOTS = 14;
const LISTED = 4;
const SLOW_MS = 2000;
const ANSWERS = [214, 198, 221, 207, 203];
const START: CheckResult[] = [
  "up",
  "up",
  "up",
  "slow",
  "up",
  "up",
  "fail",
  "up",
  "up",
  "up",
];

const CHOICES = [
  { result: "up", label: "It answers", icon: Check },
  { result: "slow", label: "It is slow", icon: Timer },
  { result: "fail", label: "It fails", icon: X },
] as const;

type Row = {
  id: number;
  result: CheckResult;
  seconds: number;
  ms: number;
  state: CheckState;
  failStreak: number;
  since: number;
};

function add(rows: Row[], result: CheckResult): Row[] {
  const last = rows.at(-1);
  const id = (last?.id ?? -1) + 1;
  const seconds = last
    ? last.seconds + (last.result === "fail" ? RETRY_SECONDS : 60)
    : 0;
  const next = nextState(
    last ?? { state: "operational", failStreak: 0 },
    result,
  );
  const usual = ANSWERS[id % ANSWERS.length]!;
  return [
    ...rows,
    {
      ...next,
      id,
      result,
      seconds,
      ms: result === "slow" ? usual * 12 : result === "fail" ? 38 : usual,
      since: last && last.state === next.state ? last.since : seconds,
    },
  ];
}

function explain(row: Row, since: string) {
  if (row.state === "down")
    return `Two failed checks in a row. Down since ${since}.`;
  if (row.result === "fail")
    return `One failed check can be a blip. The next one comes in ${RETRY_SECONDS} seconds.`;
  if (row.result === "slow")
    return `It took ${row.ms} ms, and the limit is ${SLOW_MS} ms.`;
  return `It answered in ${row.ms} ms.`;
}

// The visitor decides how the page answers. The state follows the app's own rule.
export function ChecksDemo() {
  const zone = useZone();
  const [rows, setRows] = useState(() => START.reduce(add, [] as Row[]));
  const last = rows.at(-1)!;
  const time = (seconds: number) => onTheDay("13:52", zone, seconds + 30);
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-raised/60 rounded-panel flex flex-col gap-5 p-4 sm:p-6">
        <div aria-live="polite" className="flex flex-col gap-1">
          <StateMark state={last.state} className="text-lg" />
          <p className="text-fg-muted min-h-12 sm:min-h-0">
            {explain(last, clock(time(last.since), zone))}
          </p>
        </div>
        <CheckPath checks={rows} slots={SLOTS} />
        <div className="grid grid-cols-3 gap-2 sm:flex">
          {CHOICES.map(({ result, label, icon: Icon }) => (
            <Button
              key={result}
              className="h-11 max-sm:px-2"
              onClick={() => setRows((old) => add(old, result))}
            >
              <Icon className="max-sm:hidden" />
              {label}
            </Button>
          ))}
        </div>
      </div>
      <div className="mon-checks">
        <CheckList
          checks={rows
            .slice(-LISTED)
            .reverse()
            .map((row) =>
              checkRow(row.id, time(row.seconds), row.result, row.ms),
            )}
        />
      </div>
    </div>
  );
}
