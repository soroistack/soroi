import { DESKTOP_URL, siteUrl, STATUS_URL } from "@soroi/suite";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const link = "transition-opacity duration-150 hover:opacity-70";

export function FilmEnd({ signInHref }: { signInHref: string }) {
  return (
    <section className="film-fold film-mint relative">
      <div className="flex flex-col items-start gap-8 px-4 pt-24 pb-8 sm:px-8 lg:pt-32">
        <h2 className="film-title font-display font-semibold">
          Start with a blank page
        </h2>
        <a
          href={signInHref}
          className="rounded-control inline-flex h-14 items-center bg-(--ink) px-8 text-lg font-semibold text-(--mint) transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
        <footer className="mt-20 flex w-full flex-wrap gap-x-8 gap-y-3 font-semibold">
          <span className="mr-auto">
            One login and the same people in every Soroi app
          </span>
          <a href={siteUrl(SOROI_DOMAIN)} className={link}>
            All apps
          </a>
          <a href={DESKTOP_URL} className={link}>
            Desktop apps
          </a>
          <a href={STATUS_URL} className={link}>
            Status
          </a>
        </footer>
      </div>
    </section>
  );
}
