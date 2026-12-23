import { useEffect, useRef, useState } from "react";
import { library } from "~/features/landing/demo-library";
import { PhotoMap } from "~/features/map/components/PhotoMap";
import { TileGroup } from "~/features/media/components/TileGroup";

// The real map. It loads its tiles only when a visitor comes near it.
export function MapDemo({ onOpen }: { onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState<string[] | null>(null);
  const shown = library.filter((item) => inView?.includes(item.id) ?? true);

  // effect: only the browser knows when the map is about to scroll into view.
  useEffect(() => {
    if (!box.current) return;
    const view = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px" },
    );
    view.observe(box.current);
    return () => view.disconnect();
  }, []);

  return (
    <div className="bg-raised/60 rounded-panel overflow-hidden">
      <div ref={box} className="bg-raised h-80 sm:h-96">
        {near ? (
          <PhotoMap items={library} onView={setInView} onOpen={onOpen} inPage />
        ) : null}
      </div>
      <div className="photos-in-view flex flex-col gap-3 p-4">
        <p aria-live="polite" className="text-fg-muted text-sm">
          {shown.length} of {library.length} in view
        </p>
        <TileGroup items={shown} selection={null} />
      </div>
    </div>
  );
}
