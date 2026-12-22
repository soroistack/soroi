import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { Globe, Pause, Play, RotateCcw, Share } from "lucide-react";
import { weekend } from "~/features/landing/demo-pages";
import map from "~/features/landing/map.webp";
import { TrailHubLine } from "~/features/landing/trail/components/TrailHubLine";
import { TrailThreads } from "~/features/landing/trail/components/TrailThreads";
import { LINES, trailFrames } from "~/features/landing/trail/trail-script";
import { useFrames } from "~/features/landing/use-frames";
import { DocView } from "~/features/pages/components/DocView";
import { SaveStatus } from "~/features/pages/components/SaveStatus";
import { Sheet } from "~/ui/Sheet";

const now = new Date(0);

export function TrailHero({ signInHref }: { signInHref: string }) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState<string | null>(null);
  const { index, playing, ended, toggle, playFrom } = useFrames({
    frames: trailFrames,
    still: trailFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = trailFrames[index]!.scene;
  const out = LINES.slice(0, scene.line).map((line) => line.page.id);
  return (
    <section ref={root} className="relative px-4 sm:px-8">
      <h1 className="trail-title font-display pt-8 font-semibold sm:pt-12">
        Notes that{" "}
        <span data-link="hub" data-exit="down" className="trail-link">
          link
        </span>{" "}
        to each other
      </h1>
      <div className="flex flex-col gap-6 pt-6 pb-10 sm:flex-row sm:items-center sm:justify-between lg:pb-14">
        <p className="text-fg-muted max-w-md text-lg leading-7">
          Write pages, link them with [[, and find anything from the keyboard.
        </p>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-12 items-center self-start px-7 text-base font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
        >
          Sign in
        </a>
      </div>
      <div ref={stage} className="trail-desk">
        <div id="hub" data-sheet="hub" className="trail-hub">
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
                  <TrailHubLine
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
              <div className="trail-small">
                <DocView doc={page.doc} renderPageLink={() => null} />
              </div>
            </Sheet>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={ended ? () => playFrom(0) : toggle}
        className="text-fg-muted hover:text-fg mt-4 flex h-11 cursor-pointer items-center gap-2 text-sm font-medium transition-colors duration-150"
      >
        {ended ? (
          <RotateCcw className="size-4" />
        ) : playing ? (
          <Pause className="size-4" />
        ) : (
          <Play className="size-4" />
        )}
        {ended ? "Write it again" : playing ? "Pause" : "Play"}
      </button>
      <TrailThreads root={root} shown={["hub", ...out]} />
    </section>
  );
}
