import { getRouteApi } from "@tanstack/react-router";
import { Controls } from "~/features/games/components/Controls";
import { GameFilm } from "~/features/games/components/GameFilm";
import { GetGame } from "~/features/games/components/GetGame";
import { Leaderboard } from "~/features/runs/components/Leaderboard";
import { SiteHeader } from "~/features/shell/components/SiteHeader";

const route = getRouteApi("/$game");

export function GamePage() {
  const { game, board } = route.useLoaderData();
  return (
    <main className="relative pb-24">
      <SiteHeader />
      <section className="relative flex min-h-[80dvh] items-end">
        <GameFilm id={game.id} className="absolute inset-0 size-full" />
        <div className="from-canvas via-canvas/50 absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t to-transparent" />
        <div className="relative flex flex-col gap-6 px-4 pb-6 sm:px-10">
          <h1 className="text-6xl font-semibold tracking-tight sm:text-8xl">
            {game.name}
          </h1>
          <GetGame game={game} />
        </div>
      </section>
      <div className="grid gap-16 px-4 pt-10 sm:px-10 lg:grid-cols-2">
        <section className="flex max-w-xl flex-col gap-10">
          <p className="text-fg-muted text-xl leading-relaxed">{game.about}</p>
          {board ? <Controls controls={game.controls} /> : null}
        </section>
        {board ? (
          <Leaderboard board={board} />
        ) : (
          <Controls controls={game.controls} />
        )}
      </div>
    </main>
  );
}
