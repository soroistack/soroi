import { createFileRoute, notFound } from "@tanstack/react-router";
import { GamePage } from "~/features/games/components/GamePage";
import { games } from "~/features/games/games";
import { getBoard } from "~/features/runs/functions";

export const Route = createFileRoute("/$game")({
  validateSearch: (search: Record<string, unknown>): { track?: string } => ({
    track: typeof search.track === "string" ? search.track : undefined,
  }),
  loaderDeps: ({ search }) => ({ track: search.track ?? "" }),
  loader: async ({ params, deps }) => {
    const game = games.find((g) => g.id === params.game);
    if (!game) throw notFound();
    return { game, board: game.boards ? await getBoard({ data: deps }) : null };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.game.name} · Soroi Games` },
          { name: "description", content: loaderData.game.about },
        ]
      : [],
  }),
  component: GamePage,
});
