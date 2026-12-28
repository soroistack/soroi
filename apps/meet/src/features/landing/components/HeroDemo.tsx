import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { DemoStage } from "~/features/landing/components/DemoStage";
import { JoinerScreen } from "~/features/landing/components/JoinerScreen";
import { mari, MEETING } from "~/features/landing/demo-call";
import { heroFrames, joiners } from "~/features/landing/hero-script";
import { ControlBarView } from "~/features/room/components/ControlBarView";
import { TopBarView } from "~/features/room/components/TopBarView";
import { AiSummaryButton } from "~/features/summary/components/AiSummaryButton";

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
  const people = [mari, ...joiners.slice(0, scene.joined)];
  const sharer = scene.sharing ? joiners[1] : undefined;
  return (
    <TrailHero
      title={
        <>
          Send a link and <TrailWord>talk</TrailWord>
        </>
      }
      lead="Video meetings in the browser. Open the link, say who you are and you are in."
      signInHref={signInHref}
      shown={["hub", ...joiners.slice(0, scene.sent).map((p) => p.id)]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Mari starts a meeting and copies its link. Liis, Jaan and Toomas open it on their own screens and join one after another, and then Jaan shares a floor plan with everyone."
        className="meet-desk"
      >
        <div inert className="contents">
          <div data-sheet="hub" className="meet-window">
            <div className="meet-top" data-copied={scene.copied || undefined}>
              <TopBarView {...MEETING} people={people.length} />
              {joiners.map((person) => (
                <span
                  key={person.id}
                  data-link={person.id}
                  className="meet-link"
                />
              ))}
            </div>
            <DemoStage
              people={people}
              speaking={scene.speaking}
              sharer={sharer}
            />
            <ControlBarView
              microphone
              camera
              sharing={false}
              canShare
              extra={
                <span className="hidden sm:contents">
                  <AiSummaryButton on={false} onClick={nothing} />
                </span>
              }
              onMicrophone={nothing}
              onCamera={nothing}
              onShare={nothing}
              onLeave={nothing}
            />
          </div>
          <div className="meet-others">
            {joiners.map((person, index) => (
              <div
                key={person.id}
                data-sheet={person.id}
                data-out={index < scene.sent || undefined}
                data-in={index < scene.joined || undefined}
                className="trail-sheet"
              >
                <JoinerScreen
                  person={person}
                  typed={person.guest ? scene.typed : person.name}
                  pressed={scene.pressed}
                  people={index < scene.joined ? people : null}
                  speaking={scene.speaking}
                  sharer={sharer}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Call them again" />
    </TrailHero>
  );
}
