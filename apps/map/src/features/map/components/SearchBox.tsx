import type { LngLat } from "@soroi/map-nav";
import type { ReactNode } from "react";
import type { PlaceResult } from "~/features/places/place-result";
import { useDeferredValue, useState } from "react";
import { cn } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { PlaceRow } from "~/features/map/components/PlaceRow";
import { searchQuery } from "~/features/map/queries";

// Keeps the input focused, so a click on a row lands before blur closes the list.
function keepFocus(event: { preventDefault: () => void }) {
  event.preventDefault();
}

// A search field with a result list. The list opens above the field on small screens,
// where the panel sits at the bottom. Enter picks the first result.
export function SearchBox({
  value,
  onValueChange,
  onPick,
  near,
  placeholder,
  icon,
  autoFocus,
  extraOptions,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  onPick: (place: PlaceResult) => void;
  near?: LngLat;
  placeholder: string;
  icon?: ReactNode;
  autoFocus?: boolean;
  // Rows above the results, like "Your location".
  extraOptions?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const deferred = useDeferredValue(value.trim());
  const results = useQuery({
    ...searchQuery(deferred, near),
    enabled: open && deferred.length >= 2,
  });
  const places = results.data ?? [];
  const showList = open && (places.length > 0 || Boolean(extraOptions));

  return (
    <div className={cn("relative", className)}>
      <label className="border-line bg-surface focus-within:border-accent/60 flex h-11 items-center gap-2 rounded-xl border px-3">
        {icon}
        <input
          value={value}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(event) => {
            onValueChange(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && places[0]) {
              onPick(places[0]);
              setOpen(false);
            }
            if (event.key === "Escape") setOpen(false);
          }}
          className="text-fg placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </label>
      {showList ? (
        <div
          onMouseDown={keepFocus}
          className="border-line bg-surface absolute inset-x-0 bottom-12 z-30 max-h-96 overflow-y-auto rounded-xl border p-1 shadow-xl sm:top-12 sm:bottom-auto"
        >
          {extraOptions}
          {places.map((place) => (
            <PlaceRow
              key={place.id}
              place={place}
              onClick={() => {
                onPick(place);
                setOpen(false);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
