import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroPost } from "~/features/landing/components/HeroPost";
import { HeroSite } from "~/features/landing/components/HeroSite";
import { VisitThread } from "~/features/landing/components/VisitThread";
import {
  demoColor,
  heroDays,
  heroSeries,
  QUIET_DAY,
  SAUNA,
} from "~/features/landing/demo-sites";
import { heroFrames } from "~/features/landing/hero-script";
import { useVisitPath } from "~/features/landing/use-visit-path";
import { CompareLegend } from "~/features/stats/components/CompareLegend";
import { ComparePlot } from "~/features/stats/components/ComparePlot";

const nothing = () => undefined;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]?.scene;
  const path = useVisitPath(stage, scene?.today ?? 0);
  if (!scene) return null;
  const series = heroSeries(scene.today);
  const focused = scene.today > QUIET_DAY ? SAUNA : null;
  return (
    <TrailHero
      title={
        <>
          See which site <TrailWord>grew</TrailWord> and why
        </>
      }
      lead="The visitors of all your sites on one chart. When a line jumps, open the site and see who sent them. No cookies, so no consent banner."
      signInHref={signInHref}
      shown={scene.opened ? ["hub", "site"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Jaan shares a link to the sauna. Its line grows to the top of the chart, and the sources of the site show that his post did it"
        className="analytics-stage"
      >
        <div inert className="analytics-chart">
          <div data-plot className="relative">
            <span data-sheet="hub" className="analytics-hub" />
            <ComparePlot
              series={series}
              days={heroDays}
              mode="visitors"
              colorOf={demoColor}
              focused={focused}
              onFocus={nothing}
              height="h-52 sm:h-80"
            />
          </div>
          <CompareLegend
            series={series}
            mode="visitors"
            colorOf={demoColor}
            focused={focused}
            onFocus={nothing}
          />
        </div>
        <div inert className="analytics-post">
          <HeroPost scene={scene} />
        </div>
        <div inert className="analytics-site">
          <HeroSite opened={scene.opened} />
        </div>
        {path ? (
          <VisitThread
            path={path}
            drawn={scene.posted}
            arriving={scene.arriving}
          />
        ) : null}
      </div>
      <TrailReplay film={film} again="Share it again" />
    </TrailHero>
  );
}
