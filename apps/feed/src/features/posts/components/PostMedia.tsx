import type { FeedPost } from "~/platform/router-types";

// The box takes the file's own shape from the server, so nothing moves as it loads.
// A tall file stops at most of the screen and shows whole inside the box.
export function PostMedia({
  media,
}: {
  media: NonNullable<FeedPost["media"]>;
}) {
  const style = {
    aspectRatio: `${media.width} / ${media.height}`,
    maxWidth: `${media.width}px`,
  };
  return (
    <div className="rounded-control bg-raised overflow-hidden">
      {media.kind === "video" ? (
        <video
          src={`/media/${media.id}/original`}
          poster={`/media/${media.id}/poster`}
          controls
          playsInline
          preload="metadata"
          className="max-h-media mx-auto block w-full"
          style={style}
        />
      ) : (
        <a
          href={`/media/${media.id}/original`}
          target="_blank"
          rel="noreferrer"
        >
          <img
            src={`/media/${media.id}/display`}
            alt=""
            loading="lazy"
            decoding="async"
            className="max-h-media mx-auto block w-full object-contain"
            style={style}
          />
        </a>
      )}
    </div>
  );
}
