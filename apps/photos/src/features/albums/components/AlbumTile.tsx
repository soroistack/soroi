import type { AlbumCard } from "~/platform/router-types";
import { Link } from "@tanstack/react-router";
import { Globe, Library, Users } from "lucide-react";
import { albumDatesLabel } from "~/features/albums/album-dates";
import { sharedLabel } from "~/features/albums/shared-label";
import { mediaUrl } from "~/features/media/media-item";

export function AlbumTile({ album }: { album: AlbumCard }) {
  const dates = albumDatesLabel(album.firstDay, album.lastDay);
  return (
    <Link
      to="/albums/$albumId"
      params={{ albumId: album.id }}
      className="group flex flex-col gap-2"
    >
      <span className="rounded-panel bg-raised relative block aspect-square overflow-hidden">
        {album.coverId ? (
          <img
            src={mediaUrl(album.coverId, "thumb")}
            alt=""
            loading="lazy"
            className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-103"
          />
        ) : (
          <span className="text-fg-subtle grid size-full place-items-center">
            <Library className="size-8" />
          </span>
        )}
        {album.sharedWith > 0 || album.hasLink ? (
          <span className="absolute top-2 right-2 flex gap-1">
            {album.sharedWith > 0 ? (
              <span
                title={sharedLabel(album.sharedWith)}
                className="grid size-7 place-items-center rounded-full bg-black/50 text-white"
              >
                <Users className="size-3.5" />
              </span>
            ) : null}
            {album.hasLink ? (
              <span
                title="Anyone with the link"
                className="grid size-7 place-items-center rounded-full bg-black/50 text-white"
              >
                <Globe className="size-3.5" />
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
      <span className="flex flex-col px-0.5">
        <span className="truncate font-medium">{album.title}</span>
        <span className="text-fg-subtle text-caption truncate">
          {[
            `${album.count} ${album.count === 1 ? "item" : "items"}`,
            album.ownerName,
            dates,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </Link>
  );
}
