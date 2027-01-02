import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { SearchDemo } from "~/features/landing/components/SearchDemo";
import { SharedPhone } from "~/features/landing/components/SharedPhone";
import { TasksDemo } from "~/features/landing/components/TasksDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Sheet } from "~/ui/Sheet";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="notes" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="later" className="trail-statement font-display font-medium">
          In a month you remember one word of it. That is enough for{" "}
          <TrailLink to="finding">finding it</TrailLink>
        </p>
        <TrailPage
          id="finding"
          title="Finding it"
          sheet={Sheet}
          back={{ id: "later", label: "Linked from In a month" }}
          side="left"
          text="Press ⌘K and type. Titles come first, then the text of every page. Try it here."
          next={
            <>
              Some of what you find is not a note but one of the{" "}
              <TrailLink to="tasks">Things to do</TrailLink>
            </>
          }
        >
          <SearchDemo />
        </TrailPage>
        <TrailPage
          id="tasks"
          title="Things to do"
          sheet={Sheet}
          back={{ id: "finding", label: "Linked from Finding it" }}
          side="right"
          text="Any page can be a task, with a due date or without. It leaves the list when you tick it off, and not before."
          next={
            <>
              For the ones that are not yours, there is{" "}
              <TrailLink to="sharing">Sharing a page</TrailLink>
            </>
          }
        >
          <TasksDemo />
        </TrailPage>
        <TrailPage
          id="sharing"
          title="Sharing a page"
          sheet={Sheet}
          back={{ id: "tasks", label: "Linked from Things to do" }}
          side="left"
          text="A secret link opens that page and its images. Links to pages you kept to yourself only say Private page."
          next={
            <>
              Or add someone by e-mail, and they edit just that page. The rest
              stays in <TrailLink to="app">Your notebook</TrailLink>
            </>
          }
        >
          <SharedPhone />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="Soroi Notes with an open page: links to other pages, a list and a drawn map"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your notebook
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Pages on the left, the one you write on the right. In the browser,
              or as an app for Linux and macOS that keeps every page on your
              computer and needs no account. Some of the pages can come from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Linked from Your notebook"
          side="left"
          sheet={Sheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={Sheet}
          back={{ id: "mcp", label: "Linked from Your AI agent" }}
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
      </TrailSections>
    </TrailLanding>
  );
}
