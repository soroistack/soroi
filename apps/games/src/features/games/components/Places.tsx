import type { Game } from "~/features/games/games";

export function Places({ places }: { places: NonNullable<Game["places"]> }) {
  return (
    <ul className="grid gap-x-4 gap-y-8 sm:grid-cols-2">
      {places.map((place) => (
        <li key={place.id} className="flex flex-col gap-2">
          <img
            src={`/places/${place.id}.webp`}
            alt=""
            width={1280}
            height={720}
            loading="lazy"
            className="bg-surface w-full rounded-lg"
          />
          <h2 className="text-lg font-semibold">{place.name}</h2>
        </li>
      ))}
    </ul>
  );
}
