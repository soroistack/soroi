import { getRouteApi } from "@tanstack/react-router";
import { Controls } from "~/features/games/components/Controls";
import { GameFilm } from "~/features/games/components/GameFilm";
import { GetGame } from "~/features/games/components/GetGame";
import { Places } from "~/features/games/components/Places";
import { SiteHeader } from "~/features/shell/components/SiteHeader";

const route = getRouteApi("/$game");

export function GamePage() {
  const game = route.useLoaderData();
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
      <div className="flex flex-col gap-16 px-4 pt-10 sm:px-10 lg:flex-row">
        <p className="text-fg-muted max-w-xl flex-1 text-xl leading-relaxed">
          {game.about}
        </p>
        <div className="flex-1">
          {game.controls ? <Controls controls={game.controls} /> : null}
          {game.places ? <Places places={game.places} /> : null}
        </div>
      </div>
    </main>
  );
}
