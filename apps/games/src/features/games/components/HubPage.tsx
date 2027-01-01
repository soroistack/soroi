import { GameDoor } from "~/features/games/components/GameDoor";
import { games } from "~/features/games/games";
import { SiteHeader } from "~/features/shell/components/SiteHeader";

export function HubPage() {
  return (
    <main className="relative flex min-h-dvh flex-col lg:h-dvh lg:flex-row">
      <SiteHeader />
      <h1 className="sr-only">Soroi Games</h1>
      {games.map((game) => (
        <GameDoor key={game.id} game={game} />
      ))}
    </main>
  );
}
