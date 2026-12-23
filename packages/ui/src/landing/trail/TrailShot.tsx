import type { LandingShot } from "../landing-shot";

// A wide screenshot of the app, with a tall one for phones.
export function TrailShot({ wide, phone, alt }: { wide: LandingShot; phone: LandingShot; alt: string }) {
  return (
    <picture>
      <source
        srcSet={phone.dark}
        media="(width < 40rem) and (prefers-color-scheme: dark)"
        width={phone.width}
        height={phone.height}
      />
      <source srcSet={phone.light} media="(width < 40rem)" width={phone.width} height={phone.height} />
      <source srcSet={wide.dark} media="(prefers-color-scheme: dark)" />
      <img
        src={wide.light}
        alt={alt}
        width={wide.width}
        height={wide.height}
        loading="lazy"
        className="shadow-menu rounded-panel h-auto w-full"
      />
    </picture>
  );
}
