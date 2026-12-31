import type { HeroScene } from "~/features/landing/hero-script";
import { albumDatesLabel } from "~/features/albums/album-dates";
import { AccessSelect } from "~/features/albums/components/AccessSelect";
import { sharedLabel } from "~/features/albums/shared-label";
import { fromLiis, summer } from "~/features/landing/demo-library";
import { ALBUM } from "~/features/landing/hero-script";
import { TileGroup } from "~/features/media/components/TileGroup";
import { countLabel } from "~/features/media/count-label";

const nothing = () => undefined;
// An album runs forward in time.
const weekend = [
  ...summer.filter((item) => item.takenAt < "2025-07-14").reverse(),
  ...fromLiis,
];

export function HeroAlbum({ scene }: { scene: HeroScene }) {
  const people = Number(scene.jaan !== "none") + Number(scene.liis !== "none");
  const count = weekend.length - fromLiis.length + scene.added;
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <p className="font-display text-xl font-medium tracking-tight">
          {ALBUM.slice(0, scene.typed)}
          {scene.typed < ALBUM.length ? <span className="trail-caret" /> : null}
          <span className="invisible">{ALBUM.slice(scene.typed)}</span>
        </p>
        <p className="text-fg-muted text-sm">
          {[
            countLabel(weekend.slice(0, count)),
            albumDatesLabel("2025-07-12", "2025-07-13"),
            people > 0 ? sharedLabel(people) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div
        className="photos-album"
        style={{ "--in": scene.added } as React.CSSProperties}
      >
        <TileGroup items={weekend} selection={null} />
      </div>
      <ul className="flex flex-col">
        <li className="flex items-center gap-3 py-1">
          <span className="flex-1 truncate">Jaan Tamm</span>
          <span
            className="photos-access"
            data-on={scene.jaan !== "none" || undefined}
          >
            <AccessSelect
              name="Jaan Tamm"
              value={scene.jaan}
              onChange={nothing}
            />
          </span>
        </li>
        <li className="flex items-center gap-3 py-1">
          <span className="flex-1 truncate">Liis Tamm</span>
          <span
            className="photos-access"
            data-on={scene.liis !== "none" || undefined}
          >
            <AccessSelect
              name="Liis Tamm"
              value={scene.liis}
              onChange={nothing}
            />
          </span>
        </li>
      </ul>
    </div>
  );
}
