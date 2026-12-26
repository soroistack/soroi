import type { CSSProperties } from "react";
import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { NO_RULE } from "~/features/billing/billing";
import { DayLine } from "~/features/landing/components/DayLine";
import { HeroTimer } from "~/features/landing/components/HeroTimer";
import { HeroWeek } from "~/features/landing/components/HeroWeek";
import { HoursPaper } from "~/features/landing/components/HoursPaper";
import { along, minutesOf, morning } from "~/features/landing/day-line";
import { cafeHours, plantingPlan } from "~/features/landing/demo-hours";
import { cafeReport } from "~/features/landing/demo-report";
import { heroFrames } from "~/features/landing/hero-script";

const START = minutesOf("10:25");
const END = minutesOf("12:55");
const without = cafeReport(cafeHours, NO_RULE);
const complete = cafeReport([...cafeHours, plantingPlan], NO_RULE);

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const head = START + (scene.ms ?? 0) / 60_000;
  return (
    <TrailHero
      title={
        <>
          Every <TrailWord>hour</TrailWord> on the invoice
        </>
      }
      lead="Press Start when you start working. At the end of the month, the client's hours come out as a PDF."
      signInHref={signInHref}
      shown={[
        "hub",
        ...(scene.stopped ? ["week"] : []),
        ...(scene.report ? ["report"] : []),
      ]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A timer runs from 10:25 to 12:55, the entry lands in the week, and its hours and price show in the client's report for April"
        className="time-stage"
        style={
          { "--start": along(START), "--end": along(END) } as CSSProperties
        }
      >
        <div data-sheet="hub" className="relative z-1">
          <HeroTimer scene={scene} />
        </div>
        <div className="time-day" data-running={scene.ms !== null || undefined}>
          <DayLine
            work={
              scene.ms === null
                ? morning
                : [...morning, { from: START, to: head, color: "teal" }]
            }
          />
          <span data-link="week" data-exit="down" className="time-end" />
        </div>
        <div className="time-result">
          <HeroWeek scene={scene} />
          <div
            data-sheet="report"
            data-out={scene.report || undefined}
            className="trail-sheet"
          >
            <HoursPaper
              report={scene.billed ? complete : without}
              fresh={scene.billed ? "courtyard" : null}
            />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Run it again" />
    </TrailHero>
  );
}
