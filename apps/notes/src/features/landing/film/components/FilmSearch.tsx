import searchPhone from "~/features/landing/film/shots/search-phone.webp";
import searchWide from "~/features/landing/film/shots/search-wide.webp";

export function FilmSearch() {
  return (
    <section className="film-sheet bg-canvas text-fg grid items-center gap-6 pt-20 lg:grid-cols-5 lg:gap-0 lg:pt-0">
      <div className="flex flex-col gap-5 px-4 sm:px-8 lg:col-span-2">
        <h2 className="film-heading font-display font-medium">
          Find the page by a word inside it
        </h2>
        <p className="text-fg-muted max-w-md text-lg leading-8">
          Press ⌘K and type what you remember. Titles come first, then the text
          of every page.
        </p>
      </div>
      <picture className="film-search lg:col-span-3">
        <source
          media="(width < 40rem)"
          srcSet={searchPhone}
          width={860}
          height={1234}
        />
        <img
          src={searchWide}
          alt="The search in Soroi Notes. The word stove finds a task and two pages."
          width={1600}
          height={1200}
          loading="lazy"
          className="h-auto w-full"
        />
      </picture>
    </section>
  );
}
