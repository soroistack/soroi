import type { LngLat } from "@soroi/map-nav";
import type { PlaceResult } from "~/features/places/place-result";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed } from "lucide-react";
import { SearchBox } from "~/features/map/components/SearchBox";
import { placeQuery } from "~/features/map/queries";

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
  onPick: (place: PlaceResult) => void;
  onUseLocation?: () => void;
}) {
  const place = useQuery({ ...placeQuery(stopRef), enabled: Boolean(stopRef) });
  const [draft, setDraft] = useState<string | null>(null);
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
        onPick(picked);
      }}
      extraOptions={
        onUseLocation ? (
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              onUseLocation();
            }}
            className="text-accent hover:bg-raised flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium"
          >
            <LocateFixed className="size-4" />
            Your location
          </button>
        ) : null
      }
    />
  );
}
