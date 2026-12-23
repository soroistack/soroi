import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroAlbum } from "~/features/landing/components/HeroAlbum";
import { HeroBar } from "~/features/landing/components/HeroBar";
import {
  DEMO_TODAY,
  summer,
  summerDays,
} from "~/features/landing/demo-library";
import { heroFrames } from "~/features/landing/hero-script";
import { DaySection } from "~/features/media/components/DaySection";
import { dayKeyOf, dayLabel, monthLabel } from "~/features/media/dates";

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
  const picked = summer.filter((item) =>
    scene.days.includes(dayKeyOf(item.takenAt)),
  );
  const selection = {
    ids: new Set(picked.map((item) => item.id)),
    active: picked.length > 0,
    toggle: nothing,
    setMany: nothing,
    clear: nothing,
  };
  return (
    <TrailHero
      title={
        <>
          Every photo finds its <TrailWord>day</TrailWord>
        </>
      }
      lead="Upload from your phone and your computer, in any order. Photos puts each one on the day you took it."
      signInHref={signInHref}
      shown={scene.album ? ["hub", "album"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A heap of photos sorts itself into three days on the timeline. Two of the days become an album, and Liis adds two photos of hers."
      >
        <div inert className="photos-desk">
          <div
            id="hub"
            data-sheet="hub"
            className="photos-hub rounded-panel bg-surface shadow-menu"
            data-sorted={scene.sorted === summer.length || undefined}
            style={{ "--in": scene.sorted } as React.CSSProperties}
          >
            <HeroBar
              sorted={scene.sorted}
              picked={picked.length}
              pressed={scene.pressed}
            />
            <div className="photos-heap px-7 pb-7">
              <p className="font-display text-lg font-medium tracking-tight">
                {monthLabel("2025-07")}
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-6 pt-4">
                {summerDays.map((day) => (
                  <DaySection
                    key={day.day}
                    label={dayLabel(day.day, DEMO_TODAY)}
                    place={day.place}
                    items={day.items}
                    selection={selection}
                  />
                ))}
              </div>
            </div>
          </div>
          <div
            data-sheet="album"
            data-out={scene.album || undefined}
            className="trail-sheet"
          >
            <HeroAlbum scene={scene} />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Mix them up again" />
    </TrailHero>
  );
}
