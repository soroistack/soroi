import type { LngLat } from "@soroi/map-nav";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, House, LocateFixed } from "lucide-react";
import { SearchBox } from "~/features/map/components/SearchBox";
import { placeQuery } from "~/features/map/queries";
import { SAVED_LABELS } from "~/features/saved/saved";
import { useSaved } from "~/features/saved/use-saved";

const ICONS = { home: House, work: Briefcase };
const OPTION =
  "hover:bg-raised flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors";

// One stop of a route. Shows the chosen place's name; typing searches for another.
export function StopField({
  stopRef,
  role,
  near,
  onPick,
  onUseLocation,
}: {
  stopRef: string;
  role: "from" | "to";
  near?: LngLat;
  // A stop ref: a place id or coordinates.
  onPick: (ref: string) => void;
  onUseLocation?: () => void;
}) {
  const place = useQuery({ ...placeQuery(stopRef), enabled: Boolean(stopRef) });
  const [draft, setDraft] = useState<string | null>(null);
  const saved = useSaved();
  const savedPlaces = (["home", "work"] as const).flatMap((kind) => {
    const place = saved.of(kind);
    return place ? [place] : [];
  });
  const shown = draft ?? (stopRef ? (place.data?.name ?? "") : "");
  return (
    <SearchBox
      value={shown}
      onValueChange={setDraft}
      near={near}
      autoFocus={!stopRef && role === "to"}
      placeholder={role === "from" ? "Start, or your location" : "Where to?"}
      icon={
        <span
          className={
            role === "from"
              ? "border-accent size-3 shrink-0 rounded-full border-2"
              : "bg-accent size-3 shrink-0 rounded-full"
          }
        />
      }
      onPick={(picked) => {
        setDraft(null);
        onPick(picked.id);
      }}
      extraOptions={
        onUseLocation || savedPlaces.length ? (
          <>
            {onUseLocation ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  onUseLocation();
                }}
                className={`text-accent ${OPTION}`}
              >
                <LocateFixed className="size-4" />
                Your location
              </button>
            ) : null}
            {savedPlaces.map((place) => {
              const Icon = ICONS[place.kind];
              return (
                <button
                  key={place.kind}
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    onPick(place.ref);
                  }}
                  className={`text-fg ${OPTION}`}
                >
                  <Icon className="text-fg-muted size-4" />
                  {SAVED_LABELS[place.kind]}
                  <span className="text-fg-muted min-w-0 truncate text-xs font-normal">
                    {place.name}
                  </span>
                </button>
              );
            })}
          </>
        ) : null
      }
    />
  );
}
