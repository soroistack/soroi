import { useRef } from "react";
import { cn, TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { Settings2 } from "lucide-react";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { CalendarRow } from "~/features/calendars/components/CalendarRow";
import { DemoWeek } from "~/features/landing/components/DemoWeek";
import { LiisCalendar } from "~/features/landing/components/LiisCalendar";
import { NewEventCard } from "~/features/landing/components/NewEventCard";
import { SharingCard } from "~/features/landing/components/SharingCard";
import {
  holidays,
  home,
  homeEvents,
  week,
  weekend,
  weekendEvents,
  work,
  workEvents,
} from "~/features/landing/demo-week";
import { heroFrames } from "~/features/landing/hero-script";

const nothing = () => undefined;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const liisSees = scene.sharedWith > 1;
  return (
    <TrailHero
      title={
        <>
          Share just the <TrailWord>weekend</TrailWord>
        </>
      }
      lead="Work, home and every trip get a calendar of their own. For each one you pick who sees it."
      signInHref={signInHref}
      shown={["hub", scene.sharing && "sharing", liisSees && "liis"].filter(
        (id) => id !== false,
      )}
    >
      <div ref={stage} className="cal-desk">
        <div id="hub" data-sheet="hub" className="cal-hub">
          <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-2 p-3 sm:p-5">
            <ul inert className="grid gap-x-3 sm:grid-cols-[2fr_2fr_3fr]">
              <CalendarRow
                name={work.name}
                detail="Only you"
                hue={hueStyle(work.color)}
                active
                onToggle={nothing}
              />
              <CalendarRow
                name={home.name}
                detail="Shared with 1 person"
                hue={hueStyle(home.color)}
                active
                onToggle={nothing}
              />
              <CalendarRow
                name={weekend.name}
                detail={
                  ["Only you", "Shared with 1 person", "Shared with 2 people"][
                    scene.sharedWith
                  ]
                }
                hue={hueStyle(weekend.color)}
                active
                onToggle={nothing}
                action={
                  <span
                    data-link="sharing"
                    className={cn(
                      "rounded-chip grid size-7 shrink-0 place-items-center transition-colors duration-150",
                      scene.sharing
                        ? "bg-accent/15 text-accent"
                        : "text-fg-subtle",
                    )}
                  >
                    <Settings2 className="size-4" />
                  </span>
                }
              />
            </ul>
            <DemoWeek
              days={week}
              hours={[9, 22]}
              events={[
                ...workEvents,
                ...homeEvents,
                ...weekendEvents.slice(0, scene.added),
              ]}
              holidays={holidays}
              fresh={weekend.id}
              spot={scene.spot}
              phoneSkips={3}
            />
          </div>
          {scene.title !== null ? (
            <NewEventCard
              event={weekendEvents[scene.added]!}
              title={scene.title}
              saving={scene.saving}
            />
          ) : null}
        </div>
        <div
          data-sheet="sharing"
          data-out={scene.sharing || undefined}
          className="trail-sheet"
        >
          <SharingCard
            jaan={scene.sharedWith > 0 ? "edit" : "none"}
            liis={liisSees ? "view" : "none"}
          />
        </div>
        <div
          data-sheet="liis"
          data-out={liisSees || undefined}
          className="trail-sheet"
        >
          <LiisCalendar listed={scene.listed} arrived={scene.arrived} />
        </div>
      </div>
      <TrailReplay film={film} again="Plan it again" />
    </TrailHero>
  );
}
