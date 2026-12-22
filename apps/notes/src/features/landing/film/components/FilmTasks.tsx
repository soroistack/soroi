import tasksPhone from "~/features/landing/film/shots/tasks-phone.webp";
import tasksWide from "~/features/landing/film/shots/tasks-wide.webp";

export function FilmTasks() {
  return (
    <section className="film-sheet film-fold film-light grid items-center gap-10 pt-24 pb-10 lg:grid-cols-5 lg:gap-16 lg:py-16">
      <div className="flex flex-col gap-5 px-4 sm:px-8 lg:order-last lg:col-span-2 lg:pl-0">
        <h2 className="film-heading font-display font-medium">
          Some pages are things to do
        </h2>
        <p className="max-w-md text-lg leading-8 opacity-80">
          Turn a page into a task and it joins the list, soonest due first. It
          leaves when you tick it off.
        </p>
      </div>
      <picture className="film-tasks mx-auto w-full lg:col-span-3 lg:pl-8">
        <source
          media="(width < 40rem)"
          srcSet={tasksPhone}
          width={860}
          height={1544}
        />
        <img
          src={tasksWide}
          alt="The task list in Soroi Notes with overdue, today and upcoming tasks"
          width={1600}
          height={1362}
          loading="lazy"
          className="h-auto w-full"
        />
      </picture>
    </section>
  );
}
