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
          See where the <TrailWord>page</TrailWord> ends
        </>
      }
      lead="Write offers, letters and contracts on real A4 pages. Open a Word file, and send one back."
      signInHref={signInHref}
      shown={["hub", second ? "second" : "", ...files]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="An offer is written on an A4 page. When the page is full, the next heading moves to page two. Then the offer is saved as a Word file and as a PDF."
        className="docs-desk"
      >
        <div id="hub" data-sheet="hub" className="docs-first">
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
