import type { LinkCardData } from "~/platform/router-types";
import { X } from "lucide-react";
import { LinkCard } from "~/features/links/components/LinkCard";
import { ProviderMark } from "~/features/links/components/ProviderMark";
import { PROVIDER_NAMES, providerOf } from "~/features/links/providers";

// While the server reads the page, the row shows what the link itself says: the site and the address.
export function ComposerLink({
  url,
  card,
  onRemove,
}: {
  url: string;
  card: LinkCardData | null;
  onRemove: () => void;
}) {
  const parsed = new URL(url);
  const provider = providerOf(parsed);
  return (
    <div className="relative">
      {card ? (
        <LinkCard card={card} />
      ) : (
        <div className="rounded-control bg-raised/60 text-fg-muted flex h-16 items-center gap-2 px-4 pr-12 text-sm">
          <ProviderMark provider={provider} />
          <span className="truncate">
            {provider === "web"
              ? parsed.hostname.replace(/^www\./, "")
              : PROVIDER_NAMES[provider]}
            <span className="text-fg-subtle"> · reading the link</span>
          </span>
        </div>
      )}
      <button
        type="button"
        aria-label="Remove the link card"
        onClick={onRemove}
        className="bg-surface/85 text-fg-muted hover:text-fg absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full backdrop-blur-sm"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
