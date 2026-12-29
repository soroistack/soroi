import { Link, getRouteApi } from "@tanstack/react-router";
import { clock, tracks, type Board } from "~/features/runs/tracks";

const route = getRouteApi("/$game");

export function Leaderboard({ board }: { board: Board }) {
  const { track } = route.useSearch();
  const shown = tracks.find((t) => t.id === track);
  const listed = board.top.some((row) => row.you);
  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-2xl font-semibold">Fastest drivers</h2>
      <nav className="flex flex-wrap gap-1" aria-label="Tracks">
        {[{ id: undefined, name: "Today" }, ...tracks].map((t) => (
          <Link
            key={t.name}
            from="/$game"
            search={{ track: t.id }}
            resetScroll={false}
            className={`rounded-md px-3 py-1.5 transition-colors duration-150 ${
              t.id === shown?.id
                ? "bg-raised text-fg"
                : "text-fg-muted hover:bg-surface hover:text-fg"
            }`}
          >
            {t.name}
          </Link>
        ))}
      </nav>
      {board.top.length ? (
        <ol className="flex flex-col">
          {board.top.map((row) => (
            <li
              key={`${row.place} ${row.name} ${row.timeMs}`}
              className={`flex items-baseline gap-4 rounded-md px-3 py-1.5 ${row.you ? "bg-surface" : ""}`}
            >
              <span className="text-fg-subtle w-8 font-mono tabular-nums">
                {row.place}
              </span>
              <span className="flex-1 truncate">{row.name}</span>
              <span className="font-mono tabular-nums">
                {clock(row.timeMs)}
              </span>
            </li>
          ))}
          {board.you && !listed ? (
            <li className="bg-surface mt-3 flex items-baseline gap-4 rounded-md px-3 py-1.5">
              <span className="text-fg-subtle w-8 font-mono tabular-nums">
                {board.you.place}
              </span>
              <span className="flex-1">You, of {board.total} drivers</span>
              <span className="font-mono tabular-nums">
                {clock(board.you.timeMs)}
              </span>
            </li>
          ) : null}
        </ol>
      ) : (
        <p className="text-fg-muted">
          Nobody has a time on this track yet. Sign in from the game's menu and
          your best run goes here.
        </p>
      )}
    </section>
  );
}
