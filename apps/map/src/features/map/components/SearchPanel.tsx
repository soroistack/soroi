import type { LngLat } from "@soroi/map-nav";
import { useRef, useState } from "react";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { Navigation, Search } from "lucide-react";
import { SearchBox } from "~/features/map/components/SearchBox";
import { useMapSearch } from "~/features/map/use-map-search";

export function SearchPanel({ near }: { near?: LngLat }) {
  const { search, setSearch } = useMapSearch();
  const [text, setText] = useState(search.q ?? "");
  const input = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(input.current));
  return (
    <div className="flex items-center gap-2">
      <SearchBox
        className="flex-1"
        inputRef={input}
        value={text}
        onValueChange={setText}
        near={near}
        placeholder="Search places and addresses"
        icon={<Search className="text-fg-subtle size-4" />}
        onPick={(place) => setSearch({ place: place.id, q: text })}
      />
      <button
        type="button"
        title="Directions"
        onClick={() => setSearch({ dir: "~", mode: "car" })}
        className="bg-accent text-accent-ink flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl shadow-md active:scale-97"
      >
        <Navigation className="size-5" />
      </button>
    </div>
  );
}
