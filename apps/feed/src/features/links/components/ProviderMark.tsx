import type { FeedLink } from "~/platform/router-types";
import { Globe } from "lucide-react";

const LETTERS: Record<Exclude<FeedLink["provider"], "web">, string> = {
  youtube: "YT",
  tiktok: "TT",
  instagram: "IG",
  x: "X",
  reddit: "R",
};

const HUES: Record<Exclude<FeedLink["provider"], "web">, number> = {
  youtube: 27,
  tiktok: 340,
  instagram: 330,
  x: 260,
  reddit: 40,
};

// A small square with the site's letters. Logos of other companies stay out of the app.
export function ProviderMark({ provider }: { provider: FeedLink["provider"] }) {
  if (provider === "web") return <Globe className="size-3.5 shrink-0" />;
  const hue = HUES[provider];
  return (
    <span
      aria-hidden
      className="rounded-chip text-2xs grid h-4 min-w-4 shrink-0 place-items-center px-0.5 leading-none font-semibold"
      style={{
        backgroundColor: `light-dark(oklch(0.9 0.06 ${hue}), oklch(0.38 0.08 ${hue}))`,
        color: `light-dark(oklch(0.42 0.14 ${hue}), oklch(0.9 0.07 ${hue}))`,
      }}
    >
      {LETTERS[provider]}
    </span>
  );
}
