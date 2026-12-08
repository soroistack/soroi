import type { FeedLink } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Play } from "lucide-react";
import { ProviderMark } from "~/features/links/components/ProviderMark";
import { PROVIDER_NAMES } from "~/features/links/providers";

// Wide pictures go on top of the card. Tall and square ones sit at the side, so a TikTok cover
// does not fill the screen. The size comes from the server, so the card never changes height.
export function LinkCard({ card }: { card: FeedLink }) {
  const ratio = card.image ? card.image.width / card.image.height : 0;
  const wide = ratio >= 1.25;
  const host = new URL(card.url).hostname.replace(/^www\./, "");
  const source =
    card.provider === "web"
      ? card.siteName || host
      : PROVIDER_NAMES[card.provider];
  const title =
    card.title ??
    (card.provider === "x" && card.author ? `${card.author} on X` : null) ??
    host;
  const image = card.image ? (
    <span
      className={cn(
        "bg-raised relative block shrink-0 overflow-hidden",
        wide ? "w-full" : "min-h-24 w-24 self-stretch sm:w-32",
      )}
      style={wide ? { aspectRatio: Math.min(ratio, 2) } : undefined}
    >
      <img
        src={`/media/${card.id}/link`}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 size-full object-cover"
      />
      {card.isVideo ? (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-12 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <Play className="size-5 translate-x-px fill-current" />
          </span>
        </span>
      ) : null}
    </span>
  ) : null;

  return (
    <a
      href={card.url}
      target="_blank"
      rel="noreferrer noopener"
      className={cn(
        "rounded-control bg-raised/60 hover:bg-raised group flex overflow-hidden transition-colors",
        wide ? "flex-col" : "flex-row",
      )}
    >
      {wide ? image : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3">
        <span className="text-fg-subtle text-caption flex items-center gap-1.5">
          <ProviderMark provider={card.provider} />
          <span className="truncate">
            {source}
            {card.provider === "reddit" && card.siteName?.startsWith("r/")
              ? ` · ${card.siteName}`
              : ""}
            {card.author && card.provider !== "web" ? ` · ${card.author}` : ""}
          </span>
        </span>
        <span className="line-clamp-2 font-medium group-hover:underline group-hover:underline-offset-2">
          {title}
        </span>
        {card.description ? (
          <span
            className={cn(
              "text-fg-muted text-sm",
              card.provider === "x"
                ? "line-clamp-6 whitespace-pre-line"
                : "line-clamp-2",
            )}
          >
            {card.description}
          </span>
        ) : null}
      </span>
      {wide ? null : image}
    </a>
  );
}
