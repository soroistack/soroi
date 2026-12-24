import { DemoMap } from "~/features/landing/components/DemoMap";
import { MapCredit } from "~/features/landing/components/MapCredit";
import { MapSheet } from "~/features/landing/components/MapSheet";
import { mapViews } from "~/features/landing/demo-map";

const places = [
  { ref: "w26881759", name: "Lennusadam" },
  { ref: "w26882906", name: "Kumu" },
  { ref: "w178306947", name: "Botaanikaaed" },
];

// The last sheet. Its places open on the real map.
export function WhereToSheet() {
  return (
    <section
      id="where"
      data-sheet="where"
      className="mx-auto w-full max-w-5xl scroll-mt-10"
    >
      <MapSheet className="shadow-menu">
        <DemoMap views={mapViews.last} className="map-last" />
        <div className="relative flex flex-col items-start gap-10 px-6 pt-14 pb-8 sm:px-16 sm:pt-20">
          <h2 className="trail-title font-display font-semibold">Where to?</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            {places.map((place) => (
              <a
                key={place.ref}
                href={`/?place=${place.ref}`}
                className="rounded-control bg-surface text-fg hover:text-accent flex h-11 items-center px-4 font-medium shadow-md transition-colors duration-150"
              >
                {place.name}
              </a>
            ))}
          </div>
          <a
            href="/"
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Open the map
          </a>
          <MapCredit />
        </div>
      </MapSheet>
    </section>
  );
}
