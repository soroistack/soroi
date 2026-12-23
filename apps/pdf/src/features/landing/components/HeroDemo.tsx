import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { MarkupShape } from "~/features/editor/components/MarkupShape";
import { DemoEditor } from "~/features/landing/components/DemoEditor";
import { DemoPage } from "~/features/landing/components/DemoPage";
import { HeroFiles } from "~/features/landing/components/HeroFiles";
import { HeroTools } from "~/features/landing/components/HeroTools";
import { TRIP, tripFields } from "~/features/landing/demo-forms";
import { heroFrames } from "~/features/landing/hero-script";
import trip from "~/features/landing/pages/trip.webp";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  return (
    <TrailHero
      title={
        <>
          PDFs you{" "}
          <span className="whitespace-nowrap">
            <TrailWord>fill in</TrailWord>,
          </span>{" "}
          not print
        </>
      }
      lead="Type into the form, mark what matters and sign it by hand. Then save it, all in the browser."
      signInHref={signInHref}
      shown={scene.saved ? ["hub", "saved"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Mari fills in the form for a class trip to Naissaar, highlights what to pack, signs it and saves it as a new PDF"
        className="pdf-stage"
      >
        <div inert className="pdf-hero-page">
          <span data-sheet="hub" className="pdf-first-field" />
          <span data-link="saved" className="pdf-signature-line" />
          <div className="pdf-camera" data-look={scene.look}>
            <DemoEditor plan={scene.plan} tool={scene.tool}>
              <DemoPage size={TRIP} image={trip} fields={tripFields}>
                {scene.plan.markups.map((markup) => (
                  <MarkupShape
                    key={markup.id}
                    markup={markup}
                    selected={false}
                  />
                ))}
              </DemoPage>
            </DemoEditor>
          </div>
        </div>
        <div inert className="pdf-hero-tools">
          <HeroTools scene={scene} />
        </div>
        <div inert className="pdf-hero-files">
          <HeroFiles saved={scene.saved} />
        </div>
      </div>
      <TrailReplay film={film} again="Fill it in again" />
    </TrailHero>
  );
}
