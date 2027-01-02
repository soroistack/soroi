import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { DemoWeek } from "~/features/landing/components/DemoWeek";
import { HeroCalendars } from "~/features/landing/components/HeroCalendars";
import { NewEventCard } from "~/features/landing/components/NewEventCard";
import {
  holidays,
  home,
  homeEvents,
  jaan,
  jaanEvents,
  liis,
  liisEvents,
  week,
  weekend,
  weekendEvents,
  work,
  workEvents,
} from "~/features/landing/demo-week";
import { heroFrames } from "~/features/landing/hero-script";

const own = [
  { ...work, detail: "Only you" },
  { ...home, detail: "Shared with 1 person" },
  { ...weekend, detail: "Shared with 2 people" },
];
const others = [
  { ...liis, detail: "Liis Tamm" },
  { ...jaan, detail: "Jaan Tamm · you can change it" },
];
const popping = [home.id, liis.id, jaan.id, weekend.id];

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const events = [
    ...workEvents,
    ...homeEvents,
    ...weekendEvents.slice(0, scene.added),
    ...liisEvents,
    ...jaanEvents,
  ].filter((event) => scene.ticked.includes(event.calendarId));
  return (
    <TrailHero
      title={
        <>
          See your whole <TrailWord>week</TrailWord> at once
        </>
      }
      lead="Work, home and trips in one calendar, each in its own colour. Add your family's and your team's calendars next to yours."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Mari's week in Soroi Calendar. She ticks the calendars Home, Liis and Jaan, and their events join her work in the same week. After Liis's exam on Friday she adds the bus to Võsu, and the rest of the weekend follows"
      >
        <div
          inert
          data-sheet="hub"
          className="cal-hub rounded-panel bg-surface shadow-menu p-3 sm:p-5"
        >
          <div className="cal-lists">
            <HeroCalendars
              title="My calendars"
              rows={own}
              ticked={scene.ticked}
            />
            <HeroCalendars
              title="Other calendars"
              rows={others}
              ticked={scene.ticked}
            />
          </div>
          <DemoWeek
            days={week}
            hours={[9, 22]}
            events={events}
            holidays={holidays}
            fresh={popping}
            spot={scene.spot}
            phoneSkips={4}
          />
          {scene.title !== null ? (
            <NewEventCard
              event={weekendEvents[scene.added]!}
              title={scene.title}
              saving={scene.saving}
            />
          ) : null}
        </div>
      </div>
      <TrailReplay film={film} again="Fill it again" />
    </TrailHero>
  );
}
