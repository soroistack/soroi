import type { RemoteCursor } from "~/features/live/use-live-board";
import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { BoardStage } from "~/features/board/components/BoardStage";
import { ScreenBar } from "~/features/board/components/ScreenBar";
import BookPhone from "~/features/landing/board/screens/BookPhone";
import { AgentCard } from "~/features/landing/components/AgentCard";
import { BoardBar } from "~/features/landing/components/BoardBar";
import { PlacedDemoScreen } from "~/features/landing/components/PlacedDemoScreen";
import {
  BOARD_TITLE,
  people,
  rowOf,
  screenNames,
} from "~/features/landing/demo-board";
import { heroFrames } from "~/features/landing/hero-script";

const before = rowOf(["home", "home-phone"]);
const after = rowOf(["home", "home-phone", "book", "book-phone"]);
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
  const cursors: RemoteCursor[] = [];
  if (scene.liis)
    cursors.push({ ...people.liis, x: scene.liis[0], y: scene.liis[1] });
  if (scene.jaan)
    cursors.push({ ...people.jaan, x: scene.jaan[0], y: scene.jaan[1] });
  return (
    <TrailHero
      title={
        <>
          Every screen on one <TrailWord>board</TrailWord>
        </>
      }
      lead="Your own agent designs them and pushes them here. You look at them side by side, together."
      signInHref={signInHref}
      shown={scene.open ? ["hub", "open"] : ["hub"]}
    >
      <div
        ref={stage}
        className="design-stage"
        data-landed={scene.version > 0 || undefined}
        data-open={scene.open || undefined}
      >
        <div
          data-sheet="hub"
          role="img"
          aria-label="Mari's agent pushes a booking page to a board. Liis and Jaan point at it, the agent pushes it again with bigger buttons, and Mari opens it at full size."
          className="rounded-panel shadow-menu relative z-1 overflow-hidden"
        >
          <BoardBar details="Tamme farm, a new site" cursors={cursors} />
          <div inert className="design-board design-hero-board relative">
            <BoardStage
              layout={scene.version > 0 ? after : before}
              names={screenNames}
              widths={false}
              selected={scene.open ? "book-phone" : null}
              cursors={cursors}
              renderScreen={(placed) => {
                const late = placed.id.startsWith("book");
                return (
                  <PlacedDemoScreen
                    key={late ? placed.id + scene.version : placed.id}
                    placed={placed}
                    small={scene.version === 1}
                    className={late ? "design-land" : undefined}
                  />
                );
              }}
            />
          </div>
        </div>
        <span data-link="open" className="design-anchor" />
        <div inert className="design-agent">
          <span
            data-drawn={scene.version > 0 || undefined}
            className="design-push"
          />
          <AgentCard
            prompt={scene.prompt}
            typing={scene.typing}
            push={scene.push}
          />
        </div>
        <div
          data-sheet="open"
          data-out={scene.open || undefined}
          inert={!film.ended}
          className="design-open trail-sheet rounded-panel shadow-menu overflow-hidden"
        >
          <div inert>
            <ScreenBar
              title={
                <p className="truncate text-sm font-semibold">
                  Book a time, phone
                </p>
              }
              details={`${BOARD_TITLE} · 390 px`}
              place="4 / 4"
              onBack={nothing}
              onPrevious={nothing}
            />
          </div>
          <div className="mahl">
            <BookPhone
              key={`${scene.time} ${scene.booked}`}
              start={scene.time}
              done={scene.booked}
            />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Push it again" />
    </TrailHero>
  );
}
