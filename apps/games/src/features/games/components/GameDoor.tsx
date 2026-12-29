import type { Game } from "~/features/games/games";
import { Link } from "@tanstack/react-router";
import { GameFilm } from "~/features/games/components/GameFilm";

export function GameDoor({ game }: { game: Game }) {
  return (
    <Link
      to="/$game"
      params={{ game: game.id }}
      className="group relative flex min-h-96 flex-1 items-end overflow-hidden transition-[flex-grow] duration-300 ease-out lg:hover:grow-[1.35] lg:focus-visible:grow-[1.35]"
    >
      <GameFilm id={game.id} className="absolute inset-0 size-full" />
      <div className="from-canvas via-canvas/60 absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t to-transparent" />
      <div className="relative flex flex-col gap-2 p-4 pb-8 sm:p-10">
        <h2 className="text-5xl font-semibold tracking-tight sm:text-6xl">
          {game.name}
        </h2>
        <p className="text-fg-muted max-w-md text-lg">{game.line}</p>
      </div>
    </Link>
  );
}
