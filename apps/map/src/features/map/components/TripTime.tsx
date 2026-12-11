import { nextQuarterHour } from "~/features/map/map-url";
import { useMapSearch } from "~/features/map/use-map-search";

export function TripTime() {
  const { search, setSearch } = useMapSearch();
  const choice = search.at ? (search.when ?? "depart") : "now";
  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Trip time"
        value={choice}
        onChange={(event) => {
          const next = event.target.value;
          setSearch({
            ...search,
            when: next === "now" ? undefined : (next as "depart" | "arrive"),
            at: next === "now" ? undefined : (search.at ?? nextQuarterHour()),
            r: undefined,
          });
        }}
        className="bg-raised text-fg h-9 cursor-pointer rounded-lg px-2 text-sm"
      >
        <option value="now" className="bg-surface text-fg">
          Leave now
        </option>
        <option value="depart" className="bg-surface text-fg">
          Leave at
        </option>
        <option value="arrive" className="bg-surface text-fg">
          Arrive by
        </option>
      </select>
      {search.at ? (
        <input
          type="datetime-local"
          aria-label={choice === "arrive" ? "Arrival time" : "Departure time"}
          value={search.at}
          onChange={(event) => {
            if (event.target.value)
              setSearch(
                {
                  ...search,
                  at: event.target.value.slice(0, 16),
                  r: undefined,
                },
                { replace: true },
              );
          }}
          className="bg-raised text-fg h-9 min-w-0 flex-1 rounded-lg px-2 text-sm tabular-nums"
        />
      ) : null}
    </div>
  );
}
