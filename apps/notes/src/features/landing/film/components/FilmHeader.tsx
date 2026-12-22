import { DESKTOP_URL, siteUrl, soroiLogo } from "@soroi/suite";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const link =
  "opacity-75 transition-opacity duration-150 hover:opacity-100 max-sm:hidden";

export function FilmHeader({ signInHref }: { signInHref: string }) {
  return (
    <header className="flex h-16 items-center gap-6 px-4 font-semibold sm:px-8">
      <a
        href={siteUrl(SOROI_DOMAIN)}
        className="mr-auto flex items-center gap-2.5"
      >
        <img src={soroiLogo} alt="" className="size-7 rounded-md" />
        <span className="font-display text-base tracking-tight">
          Soroi Notes
        </span>
      </a>
      <a href="#changes" className={link}>
        Changes
      </a>
      <a href={DESKTOP_URL} className={link}>
        Desktop app
      </a>
      <a
        href={signInHref}
        className="flex h-11 items-center opacity-90 transition-opacity duration-150 hover:opacity-100"
      >
        Sign in
      </a>
    </header>
  );
}
