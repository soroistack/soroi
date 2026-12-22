import appDark from "~/features/landing/trail/shots/app-dark.webp";
import appLight from "~/features/landing/trail/shots/app-light.webp";
import appPhoneDark from "~/features/landing/trail/shots/app-phone-dark.webp";
import appPhoneLight from "~/features/landing/trail/shots/app-phone-light.webp";

export function TrailAppShot() {
  return (
    <picture>
      <source
        srcSet={appPhoneDark}
        media="(width < 40rem) and (prefers-color-scheme: dark)"
        width={780}
        height={1240}
      />
      <source
        srcSet={appPhoneLight}
        media="(width < 40rem)"
        width={780}
        height={1240}
      />
      <source srcSet={appDark} media="(prefers-color-scheme: dark)" />
      <img
        src={appLight}
        alt="Soroi Notes with an open page: links to other pages, a list and a drawn map"
        width={1920}
        height={1200}
        loading="lazy"
        className="shadow-menu rounded-panel h-auto w-full"
      />
    </picture>
  );
}
