import { useRef, useState } from "react";
import { cn, TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { Globe, Share } from "lucide-react";
import { HeroLine } from "~/features/landing/components/HeroLine";
import { weekend } from "~/features/landing/demo-pages";
import { heroFrames, LINES } from "~/features/landing/hero-script";
import map from "~/features/landing/map.webp";
import { DocView } from "~/features/pages/components/DocView";
import { SaveStatus } from "~/features/pages/components/SaveStatus";
import { Sheet } from "~/ui/Sheet";

const now = new Date(0);

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState<string | null>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]!.scene;
  const out = LINES.slice(0, scene.line).map((line) => line.page.id);
  return (
    <TrailHero
      title={
        <>
          Notes that <TrailWord>link</TrailWord> to each other
        </>
      }
      lead="Write pages, link them with [[, and find anything from the keyboard."
      signInHref={signInHref}
      shown={["hub", ...out]}
    >
      <div ref={stage} className="notes-desk">
        <div id="hub" data-sheet="hub" className="notes-hub">
          <Sheet className="flex flex-col gap-5 px-5 pt-6 pb-7 sm:px-10 sm:pt-8 sm:pb-10">
            <div className="flex items-center gap-4 pr-8">
              <SaveStatus
                state={scene.saving ? "saving" : "saved"}
                updatedAt={now}
                now={now}
              />
              <span
                className={cn(
                  "text-caption flex items-center gap-1.5 font-medium transition-colors duration-300",
                  scene.shared ? "text-accent" : "text-fg-subtle",
                )}
              >
                {scene.shared ? (
                  <Globe className="size-3.5" />
                ) : (
                  <Share className="size-3.5" />
                )}
                {scene.shared ? "Shared" : "Share"}
              </span>
            </div>
            <p className="font-display text-2xl leading-tight font-medium tracking-tight sm:text-4xl">
              {weekend.title}
            </p>
            <div className="doc">
              <p>The bus leaves Tallinn on Friday at 16:20.</p>
              <ul>
                {LINES.map((line, i) => (
                  <HeroLine
                    key={line.page.id}
                    line={line}
                    typed={i === scene.line ? scene.typed : 0}
                    search={i === scene.line ? scene.search : null}
                    linked={i < scene.line}
                    onOpen={() => setFront(line.page.id)}
                  />
                ))}
              </ul>
              <img
                src={map}
                alt=""
                width={960}
                height={512}
                className="max-sm:hidden"
              />
            </div>
          </Sheet>
        </div>
        {LINES.map(({ page }) => (
          <div
            key={page.id}
            data-sheet={page.id}
            data-out={out.includes(page.id) || undefined}
            data-front={front === page.id || undefined}
            className="trail-sheet"
          >
            <Sheet className="flex flex-col gap-4 px-6 pt-6 pb-7 sm:px-7">
              <p className="font-display pr-6 text-xl leading-tight font-medium tracking-tight">
                {page.title}
              </p>
              <div className="notes-small">
                <DocView doc={page.doc} renderPageLink={() => null} />
              </div>
            </Sheet>
          </div>
        ))}
      </div>
      <TrailReplay film={film} again="Write it again" />
    </TrailHero>
  );
}
