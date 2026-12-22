import { FilmChanges } from "~/features/landing/film/components/FilmChanges";
import { FilmEnd } from "~/features/landing/film/components/FilmEnd";
import { FilmHeader } from "~/features/landing/film/components/FilmHeader";
import { FilmHero } from "~/features/landing/film/components/FilmHero";
import { FilmMore } from "~/features/landing/film/components/FilmMore";
import { FilmSearch } from "~/features/landing/film/components/FilmSearch";
import { FilmShare } from "~/features/landing/film/components/FilmShare";
import { FilmTasks } from "~/features/landing/film/components/FilmTasks";
import { accountLoginUrl } from "~/platform/account-links";

export function FilmLanding() {
  const signInHref = accountLoginUrl("/");
  return (
    <div className="film overflow-x-clip">
      <div className="film-mint">
        <FilmHeader signInHref={signInHref} />
        <FilmHero signInHref={signInHref} />
      </div>
      <main>
        <FilmSearch />
        <FilmTasks />
        <FilmShare />
        <div className="bg-canvas relative flex flex-col gap-28 pt-28 sm:gap-44 sm:pt-44">
          <FilmMore />
          <FilmChanges />
          <FilmEnd signInHref={signInHref} />
        </div>
      </main>
    </div>
  );
}
