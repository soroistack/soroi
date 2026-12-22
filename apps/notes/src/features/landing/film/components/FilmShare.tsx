import phone from "~/features/landing/film/shots/phone.webp";

export function FilmShare() {
  return (
    <section className="film-sheet film-fold film-mint grid gap-14 overflow-hidden px-4 pt-24 sm:px-8 lg:grid-cols-2 lg:items-center lg:pt-0">
      <div className="flex flex-col gap-5">
        <h2 className="film-heading font-display font-medium">
          Share one page, keep the rest
        </h2>
        <p className="max-w-md text-lg leading-8 font-medium">
          A secret link opens that page and its images. Links to pages you kept
          to yourself only say Private page.
        </p>
      </div>
      <div className="film-handset mx-auto w-80 max-w-full lg:w-96 lg:self-end">
        <img
          src={phone}
          alt="A shared page on a phone. Links to other pages read Private page."
          width={640}
          height={1385}
          loading="lazy"
          className="h-auto w-full"
        />
      </div>
    </section>
  );
}
