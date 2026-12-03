import type { MediaDetail } from "~/platform/router-types";
import { Link } from "@tanstack/react-router";
import {
  Aperture,
  CalendarDays,
  Image as ImageIcon,
  Library,
  MapPin,
  User,
  X,
} from "lucide-react";
import { DescriptionEditor } from "~/features/media/components/DescriptionEditor";
import { InfoRow } from "~/features/media/components/InfoRow";
import { LabelsEditor } from "~/features/media/components/LabelsEditor";
import { fullDateLabel } from "~/features/media/dates";
import { fileSizeLabel } from "~/features/media/file-size";

export function ViewerInfo({
  detail,
  onClose,
}: {
  detail: MediaDetail;
  onClose: () => void;
}) {
  const megapixels =
    detail.width && detail.height ? (detail.width * detail.height) / 1e6 : 0;
  const settings = [
    detail.settings.aperture ? `ƒ/${detail.settings.aperture}` : null,
    detail.settings.exposure,
    detail.settings.focalLength
      ? `${Math.round(detail.settings.focalLength)} mm`
      : null,
    detail.settings.iso ? `ISO ${detail.settings.iso}` : null,
  ].filter(Boolean);
  return (
    <aside className="bg-surface text-fg border-line absolute inset-0 z-20 flex flex-col overflow-y-auto border-l md:static md:w-90 md:shrink-0">
      <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
        <h2 className="font-display text-base font-medium">Info</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close info"
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-5 px-5 pb-6">
        {detail.canEdit ? (
          <>
            <DescriptionEditor
              key={detail.id}
              id={detail.id}
              value={detail.description}
            />
            <LabelsEditor id={detail.id} labels={detail.labels} />
          </>
        ) : detail.description || detail.labels.length ? (
          <div className="flex flex-col gap-2 text-sm">
            {detail.description ? <p>{detail.description}</p> : null}
            {detail.labels.length ? (
              <p className="text-fg-muted">{detail.labels.join(", ")}</p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-4">
          <InfoRow icon={CalendarDays} title={fullDateLabel(detail.takenAt)} />
          <InfoRow
            icon={ImageIcon}
            title={detail.fileName}
            lines={[
              [
                megapixels >= 0.1 ? `${megapixels.toFixed(1)} MP` : null,
                detail.width ? `${detail.width} × ${detail.height}` : null,
                fileSizeLabel(detail.size),
              ]
                .filter(Boolean)
                .join(" · "),
            ]}
          />
          {detail.camera ? (
            <InfoRow
              icon={Aperture}
              title={detail.camera}
              lines={[
                detail.settings.lens ?? null,
                settings.join(" · ") || null,
              ]}
            />
          ) : null}
          {detail.latitude !== null && detail.longitude !== null ? (
            <InfoRow
              icon={MapPin}
              title={detail.place ?? "Location"}
              lines={[
                `${detail.latitude.toFixed(4)}, ${detail.longitude.toFixed(4)}`,
              ]}
              action={
                <Link
                  to="/map"
                  search={{ focus: detail.id }}
                  className="text-accent text-caption font-medium hover:underline"
                >
                  Show on map
                </Link>
              }
            />
          ) : detail.place ? (
            <InfoRow icon={MapPin} title={detail.place} />
          ) : null}
          {detail.ownerName ? (
            <InfoRow icon={User} title={`Shared by ${detail.ownerName}`} />
          ) : null}
          {detail.albums.length ? (
            <InfoRow
              icon={Library}
              title="In albums"
              action={
                <span className="flex flex-wrap gap-1.5">
                  {detail.albums.map((album) => (
                    <Link
                      key={album.id}
                      to="/albums/$albumId"
                      params={{ albumId: album.id }}
                      className="rounded-chip bg-raised hover:bg-accent/15 px-2 py-0.5 text-sm"
                    >
                      {album.title}
                    </Link>
                  ))}
                </span>
              }
            />
          ) : null}
        </div>
      </div>
    </aside>
  );
}
