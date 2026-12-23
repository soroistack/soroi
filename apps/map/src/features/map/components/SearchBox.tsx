import type { LngLat } from "@soroi/map-nav";
import type { ReactNode, RefObject } from "react";
import type { PlaceResult } from "~/features/places/place-result";
import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PlaceRow } from "~/features/map/components/PlaceRow";
import { searchQuery } from "~/features/map/queries";

// Keeps the input focused, so a click on a row lands before blur closes the list.
function keepFocus(event: { preventDefault: () => void }) {
  event.preventDefault();
}

// A search field with a result list. The list opens above the field on small screens,
// where the panel sits at the bottom. Arrow keys move through the results, Enter picks one.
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
  inputRef,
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
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState(value.trim());
  // Waits for a short pause in typing, so each key does not start a new search.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(value.trim()), 150);
    return () => clearTimeout(timer);
  }, [value]);
  const results = useQuery({
    ...searchQuery(query, near),
    enabled: open && query.length >= 2,
    // Keeps the old results on screen until the new ones arrive, so the list does not flicker.
    placeholderData: keepPreviousData,
  });
  const places = query.length >= 2 ? (results.data ?? []) : [];
  const showList = open && (places.length > 0 || Boolean(extraOptions));
  const current = Math.min(active, Math.max(0, places.length - 1));

  const pick = (place: PlaceResult) => {
    onPick(place);
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <label className="border-line bg-surface focus-within:border-accent/60 flex h-11 items-center gap-2 rounded-xl border px-3">
        {icon}
        <input
          ref={inputRef}
          value={value}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(event) => {
            onValueChange(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          role="combobox"
          aria-expanded={showList}
          aria-autocomplete="list"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              if (!places.length) return;
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActive((current + step + places.length) % places.length);
            }
            if (event.key === "Enter" && places[current]) {
              event.preventDefault();
              pick(places[current]);
            }
            if (event.key === "Escape") setOpen(false);
          }}
          className="text-fg placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </label>
      {showList ? (
        <div
          role="listbox"
          onMouseDown={keepFocus}
          className="border-line bg-surface absolute inset-x-0 bottom-12 z-30 max-h-96 overflow-y-auto rounded-xl border p-1 shadow-xl sm:top-12 sm:bottom-auto"
        >
          {extraOptions}
          {places.map((place, index) => (
            <PlaceRow
              key={place.id}
              place={place}
              active={index === current}
              onHover={() => setActive(index)}
              onClick={() => pick(place)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
