import { Briefcase, House } from "lucide-react";
import { joinStops } from "~/features/map/map-url";
import { useMapSearch } from "~/features/map/use-map-search";
import { SAVED_LABELS } from "~/features/saved/saved";
import { useSaved } from "~/features/saved/use-saved";
import { accountLoginUrl } from "~/platform/account-links";

const ICONS = { home: House, work: Briefcase };

export function SavedPlaces() {
  const { search, setSearch } = useMapSearch();
  const saved = useSaved();
  if (saved.loading) return null;
  const signedIn = saved.places !== null;
  return (
    <div className="bg-surface/95 grid grid-cols-2 gap-1 rounded-2xl p-1 shadow-xl backdrop-blur-xl">
      {(["home", "work"] as const).map((kind) => {
        const Icon = ICONS[kind];
        const place = saved.of(kind);
        const body = (
          <>
            <span className="bg-raised text-fg-muted flex size-8 shrink-0 items-center justify-center rounded-lg">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="text-fg block text-sm font-medium">
                {SAVED_LABELS[kind]}
              </span>
              <span className="text-fg-muted block truncate text-xs">
                {place?.name ?? (signedIn ? "Not set" : "Sign in to save")}
              </span>
            </span>
          </>
        );
        const row =
          "hover:bg-raised flex min-w-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-left";
        if (!signedIn)
          return (
            <a key={kind} href={accountLoginUrl("/")} className={row}>
              {body}
            </a>
          );
        return (
          <button
            key={kind}
            type="button"
            title={
              place
                ? `Directions to ${SAVED_LABELS[kind].toLowerCase()}`
                : `Open a place and save it as ${SAVED_LABELS[kind].toLowerCase()}`
            }
            disabled={!place}
            onClick={() =>
              place &&
              setSearch({
                dir: joinStops(["", place.ref]),
                mode: search.mode ?? "car",
              })
            }
            className={`${row} disabled:cursor-default disabled:hover:bg-transparent`}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}
