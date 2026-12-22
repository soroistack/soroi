import { useRef } from "react";
import { FilmControls } from "~/features/landing/film/components/FilmControls";
import { FilmStage } from "~/features/landing/film/components/FilmStage";
import { film } from "~/features/landing/film/film-script";
import { useFrames } from "~/features/landing/use-frames";

export function FilmHero({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const { index, playing, toggle, playFrom } = useFrames({
    frames: film.frames,
    still: film.still,
    loop: true,
    stage,
  });
  return (
    <section className="flex flex-col">
      <div className="flex flex-col gap-6 px-4 pt-6 pb-8 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:gap-10 lg:pt-8">
        <h1 className="film-title font-display font-semibold">
          Notes that link to each other
        </h1>
        <div className="flex max-w-md flex-col items-start gap-5 lg:max-w-72 lg:shrink-0 lg:pb-2">
          <p className="text-lg leading-7 font-medium">
            Write pages, link them with [[, and find anything from the keyboard.
          </p>
          <a
            href={signInHref}
            className="rounded-control inline-flex h-12 items-center bg-(--ink) px-6 text-base font-semibold text-(--mint) transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </div>
      <FilmStage scene={film.frames[index]!.scene} stage={stage} />
      <FilmControls
        index={index}
        playing={playing}
        onToggle={toggle}
        onSeek={playFrom}
      />
    </section>
  );
}
