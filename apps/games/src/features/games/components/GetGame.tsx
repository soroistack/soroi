import type { Game } from "~/features/games/games";
import { useEffect, useState } from "react";
import { downloadUrl, systems } from "~/features/games/games";

const MAIN =
  "bg-accent text-accent-ink rounded-md px-6 py-3 text-lg font-semibold transition-[filter] duration-150 hover:brightness-110";

export function GetGame({ game }: { game: Game }) {
  const [own, setOwn] = useState<string>("windows");

  // effect: only the browser knows which system it runs on.
  useEffect(() => {
    if (/Mac/.test(navigator.userAgent)) setOwn("macos");
    else if (/Linux/.test(navigator.userAgent)) setOwn("linux");
  }, []);

  const system = systems.find((s) => s.id === own)!;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      {game.play ? (
        <a href={game.play} className={MAIN}>
          Play in the browser
        </a>
      ) : (
        <a href={downloadUrl(game, system.ending)} className={MAIN}>
          Download for {system.name}
        </a>
      )}
      <p className="text-fg-muted flex gap-4">
        {systems
          .filter((s) => game.play || s !== system)
          .map((s) => (
            <a
              key={s.id}
              href={downloadUrl(game, s.ending)}
              className="hover:text-fg underline-offset-4 transition-colors duration-150 hover:underline"
            >
              {s.name}
            </a>
          ))}
      </p>
    </div>
  );
}
