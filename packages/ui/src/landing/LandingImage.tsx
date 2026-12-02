import type { LandingShot } from "./landing-shot";

export function LandingImage({ shot, alt, eager = false }: { shot: LandingShot; alt: string; eager?: boolean }) {
  return (
    <picture>
      <source srcSet={shot.dark} media="(prefers-color-scheme: dark)" />
      <img
        src={shot.light}
        alt={alt}
        width={shot.width}
        height={shot.height}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        className="rounded-panel border-line-strong bg-surface shadow-menu h-auto w-full border"
      />
    </picture>
  );
}
