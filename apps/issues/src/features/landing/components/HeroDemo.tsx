import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { HeroColumn } from "~/features/landing/components/HeroColumn";
import { HeroComposer } from "~/features/landing/components/HeroComposer";
import { HeroKeys } from "~/features/landing/components/HeroKeys";
import { HeroThread } from "~/features/landing/components/HeroThread";
import {
  demoLookup,
  demoOverview,
  heroCards,
  sunday,
} from "~/features/landing/demo-workspace";
import { heroFrames } from "~/features/landing/hero-script";
import { useHeroRoute } from "~/features/landing/use-hero-route";

const columns = demoOverview.states.filter(
  (s) => s.kind !== "backlog" && s.kind !== "canceled",
);
// How many cards stand above the new issue in each column.
const ABOVE = [0, 1, 0, 1];
const withComment = { ...sunday, commentCount: 1 };

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const route = useHeroRoute(board);
  const scene = heroFrames[film.index]?.scene;
  if (!scene) return null;
  const { stop } = scene;
  const slot = route.slots[stop ?? 0];
  const card = (
    <IssueCard
      card={scene.commented ? withComment : sunday}
      lookup={demoLookup}
      viewerId=""
      href="#issue"
      lifted={scene.lifted}
    />
  );
  return (
    <TrailHero
      title={
        <>
          <TrailWord>Write</TrailWord> it down, see it done
        </>
      }
      lead="An issue board for small teams. Press C, write one line, and move the card until the work is finished."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A new issue is written, gets a person and a label, and moves over the board from Todo to Done"
        className="issues-stage"
      >
        <div
          ref={board}
          inert
          className="issues-board"
          style={{
            translate: `${-Math.min(route.hidden, slot && stop ? slot.left - 6 : 0)}px`,
          }}
        >
          {columns.map((state, i) => (
            <HeroColumn
              key={state.id}
              state={state}
              cards={heroCards.filter((c) => c.stateId === state.id)}
              before={ABOVE[i] ?? 0}
              here={stop === i}
              slot={
                <div
                  data-slot
                  data-here={stop === i || undefined}
                  data-passed={(stop !== null && stop > i) || undefined}
                  className="issues-slot"
                >
                  {i === 0 ? (
                    <span
                      data-sheet="hub"
                      className="absolute top-0 right-0 left-20"
                    />
                  ) : null}
                  <div className="invisible min-h-0 overflow-hidden">
                    {card}
                  </div>
                </div>
              }
            />
          ))}
          <HeroThread route={route} stop={stop} />
          <div
            data-here={slot && stop !== null ? true : undefined}
            className="issues-traveller"
            style={
              slot && {
                width: slot.width,
                translate: `${slot.left}px ${slot.top}px`,
              }
            }
          >
            {card}
          </div>
        </div>
        <div inert>
          <HeroComposer scene={scene} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-8">
        <TrailReplay film={film} again="Write it again" />
        <HeroKeys pressed={scene.pressed} />
      </div>
    </TrailHero>
  );
}
