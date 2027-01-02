import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { FileTile } from "~/features/landing/components/FileTile";
import { HeroPage } from "~/features/landing/components/HeroPage";
import { HeroTools } from "~/features/landing/components/HeroTools";
import { doc } from "~/features/landing/demo-doc";
import { OFFER_TITLE } from "~/features/landing/demo-offer";
import { heroFrames } from "~/features/landing/hero-script";

const blank = doc();

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const { second, files } = scene;
  return (
    <TrailHero
      title={
        <>
          <TrailWord>Write</TrailWord> offers and contracts
        </>
      }
      lead="Type on real A4 pages, in the browser. Open the Word files people send you, and send back Word or PDF."
      signInHref={signInHref}
      shown={["hub", second ? "second" : "", ...files]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="An offer is written on A4 pages, with a table of prices, a list and a drawing. Then it is saved as a Word file and as a PDF."
        className="docs-desk"
      >
        <div id="hub" className="docs-first">
          <span data-sheet="hub" className="docs-heading" />
          <HeroPage
            doc={scene.first}
            number={second ? 1 : null}
            writing={scene.writing === 1}
          />
          <span data-link="second" className="docs-page-end" />
        </div>
        <div
          data-sheet="second"
          data-out={second ? true : undefined}
          className="trail-sheet docs-second"
        >
          <HeroPage
            doc={second ?? blank}
            number={2}
            writing={scene.writing === 2}
          >
            <span data-link="docx" className="docs-signed" />
            <span data-link="pdf" className="docs-signed" />
          </HeroPage>
        </div>
        <div className="docs-tools">
          <HeroTools scene={scene} />
        </div>
        <div className="docs-files">
          <div
            data-sheet="docx"
            data-out={files.includes("docx") || undefined}
            className="trail-sheet"
          >
            <FileTile type="W" name={`${OFFER_TITLE}.docx`}>
              Opens in Word, with the table and the drawing.
            </FileTile>
          </div>
          <div
            data-sheet="pdf"
            data-out={files.includes("pdf") || undefined}
            className="trail-sheet"
          >
            <FileTile type="PDF" name={`${OFFER_TITLE}.pdf`}>
              The same two pages, ready to print.
            </FileTile>
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Write it again" />
    </TrailHero>
  );
}
