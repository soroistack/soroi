import { useRef } from "react";
import { desktopAppUrl, siteUrl, soroiLogo, STATUS_URL } from "@soroi/suite";
import { TrailAppShot } from "~/features/landing/trail/components/TrailAppShot";
import { TrailChanges } from "~/features/landing/trail/components/TrailChanges";
import { TrailHero } from "~/features/landing/trail/components/TrailHero";
import { TrailLink } from "~/features/landing/trail/components/TrailLink";
import { TrailPage } from "~/features/landing/trail/components/TrailPage";
import { TrailPhoneShot } from "~/features/landing/trail/components/TrailPhoneShot";
import { TrailSearch } from "~/features/landing/trail/components/TrailSearch";
import { TrailTasks } from "~/features/landing/trail/components/TrailTasks";
import { TrailThreads } from "~/features/landing/trail/components/TrailThreads";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Sheet } from "~/ui/Sheet";

const nav =
  "text-fg-muted hover:text-fg flex min-h-11 items-center transition-colors duration-150";

export function TrailLanding() {
  const signInHref = accountLoginUrl("/");
  const pages = useRef<HTMLDivElement>(null);
  return (
    <div className="trail mx-auto max-w-screen-2xl overflow-x-clip">
      <header className="flex h-16 items-center gap-6 px-4 font-medium sm:px-8">
        <a
          href={siteUrl(SOROI_DOMAIN)}
          className="mr-auto flex items-center gap-2.5"
        >
          <img src={soroiLogo} alt="" className="size-7 rounded-md" />
          <span className="font-display text-base tracking-tight">
            Soroi Notes
          </span>
        </a>
        <a href="#changes" className={`${nav} max-sm:hidden`}>
          Changes
        </a>
        <a href={desktopAppUrl("notes")} className={`${nav} max-sm:hidden`}>
          Desktop app
        </a>
        <a href={signInHref} className={nav}>
          Sign in
        </a>
      </header>
      <main>
        <TrailHero signInHref={signInHref} />
        <div
          ref={pages}
          className="relative flex flex-col gap-28 px-4 pt-28 sm:gap-36 sm:px-8 sm:pt-44"
        >
          <p id="later" className="trail-statement font-display font-medium">
            In a month you remember one word of it. That is enough for{" "}
            <TrailLink to="finding">finding it</TrailLink>
          </p>
          <TrailPage
            id="finding"
            title="Finding it"
            from={{ id: "later", title: "In a month" }}
            side="left"
            text="Press ⌘K and type. Titles come first, then the text of every page. Try it here."
            next={
              <>
                Some of what you find is not a note but one of the{" "}
                <TrailLink to="tasks">Things to do</TrailLink>
              </>
            }
          >
            <TrailSearch />
          </TrailPage>
          <TrailPage
            id="tasks"
            title="Things to do"
            from={{ id: "finding", title: "Finding it" }}
            side="right"
            text="Any page can be a task, with a due date or without. It leaves the list when you tick it off, and not before."
            next={
              <>
                For the ones that are not yours, there is{" "}
                <TrailLink to="sharing">Sharing a page</TrailLink>
              </>
            }
          >
            <TrailTasks />
          </TrailPage>
          <TrailPage
            id="sharing"
            title="Sharing a page"
            from={{ id: "tasks", title: "Things to do" }}
            side="left"
            text="A secret link opens that page and its images. Links to pages you kept to yourself only say Private page."
            next={
              <>
                Or add someone by e-mail, and they edit just that page. The rest
                stays in <TrailLink to="app">Your notebook</TrailLink>
              </>
            }
          >
            <TrailPhoneShot />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailAppShot />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your notebook
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                Pages on the left, the one you write on the right. In the
                browser, or as an app for Linux and macOS that keeps every page
                on your computer and needs no account. What is new in it is
                under <TrailLink to="changes">Changes</TrailLink>
              </p>
            </div>
          </section>
          <TrailPage
            id="changes"
            title="Changes"
            from={{ id: "app", title: "Your notebook" }}
            side="right"
            text="What is new in Notes, latest first."
            next={
              <>
                The next change is yours, on{" "}
                <TrailLink to="blank">A blank page</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <section
            id="blank"
            data-sheet="blank"
            className="mx-auto w-full max-w-4xl"
          >
            <Sheet className="flex flex-col items-start gap-10 px-6 pt-14 pb-14 sm:px-16 sm:pt-20 sm:pb-24">
              <h2 className="trail-title font-display font-semibold">
                <span className="trail-caret trail-blink" />A blank page
              </h2>
              <a
                href={signInHref}
                className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
              >
                Sign in
              </a>
            </Sheet>
          </section>
          <TrailThreads root={pages} />
        </div>
      </main>
      <footer className="mt-24 flex flex-wrap items-center gap-x-8 px-4 pb-8 text-sm font-medium sm:px-8">
        <span className="text-fg-muted mr-auto py-3">
          One login and the same people in every Soroi app
        </span>
        <a href={siteUrl(SOROI_DOMAIN)} className={nav}>
          All apps
        </a>
        <a href={desktopAppUrl("notes")} className={nav}>
          Desktop app
        </a>
        <a href={STATUS_URL} className={nav}>
          Status
        </a>
      </footer>
    </div>
  );
}
