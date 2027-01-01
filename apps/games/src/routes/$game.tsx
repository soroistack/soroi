import { createFileRoute, notFound } from "@tanstack/react-router";
import { GamePage } from "~/features/games/components/GamePage";
import { games } from "~/features/games/games";

export const Route = createFileRoute("/$game")({
  loader: ({ params }) => {
    const game = games.find((g) => g.id === params.game);
    if (!game) throw notFound();
    return game;
  },
  head: ({ loaderData: game }) => ({
    meta: game
      ? [
          { title: `${game.name} · Soroi Games` },
          { name: "description", content: game.about },
          { property: "og:title", content: game.name },
          { property: "og:description", content: game.line },
          {
            property: "og:image",
            content: `https://games.soroi.dev/films/${game.id}.jpg`,
          },
        ]
      : [],
  }),
  component: GamePage,
});
