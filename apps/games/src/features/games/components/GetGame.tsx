import type { Game } from "~/features/games/games";
import { PlayButton } from "~/features/games/components/PlayButton";
import { downloadUrl, systems } from "~/features/games/games";

export function GetGame({ game }: { game: Game }) {
  if (!game.play) {
    return (
      <p className="max-w-lg text-lg">
        Still being built. It will be a free download for Windows, macOS and
        Linux.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <PlayButton href={game.play} />
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        Or download it for
        {systems.map((system) => (
          <a
            key={system.name}
            href={downloadUrl(game, system.ending)}
            className="hover:text-accent underline underline-offset-4 transition-colors duration-150"
          >
            {system.name}
          </a>
        ))}
      </p>
    </div>
  );
}
