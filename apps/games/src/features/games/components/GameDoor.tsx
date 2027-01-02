import type { Game } from "~/features/games/games";
import { Link } from "@tanstack/react-router";
import { GameFilm } from "~/features/games/components/GameFilm";
import { PlayButton } from "~/features/games/components/PlayButton";

export function GameDoor({ game }: { game: Game }) {
  return (
    <section className="relative isolate flex min-h-96 flex-1 items-end overflow-hidden transition-[flex-grow] duration-300 ease-out lg:hover:grow-[1.35] lg:has-focus-visible:grow-[1.35]">
      <GameFilm id={game.id} className="absolute inset-0 -z-10 size-full" />
      <div className="from-canvas via-canvas/60 absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-linear-to-t to-transparent" />
      <div className="flex flex-col items-start gap-3 p-4 pb-8 sm:p-10">
        <h2 className="text-5xl font-semibold tracking-tight sm:text-6xl">
          <Link
            to="/$game"
            params={{ game: game.id }}
            className="after:absolute after:inset-0"
          >
            {game.name}
          </Link>
        </h2>
        <p className="max-w-md text-lg">{game.line}</p>
        <div className="relative mt-3 flex min-h-13 items-center">
          {game.play ? (
            <PlayButton href={game.play} />
          ) : (
            <p className="text-fg-muted">Still being built</p>
          )}
        </div>
      </div>
    </section>
  );
}
