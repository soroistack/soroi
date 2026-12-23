import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { EmptyWeek } from "~/features/landing/components/EmptyWeek";
import { EventSheet } from "~/features/landing/components/EventSheet";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LayersDemo } from "~/features/landing/components/LayersDemo";
import { NotesDemo } from "~/features/landing/components/NotesDemo";
import { RepeatDemo } from "~/features/landing/components/RepeatDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="calendar" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="same" className="trail-statement font-display font-medium">
          Most weeks look like the last one. Write those down{" "}
          <TrailLink to="once">once</TrailLink>
        </p>
        <TrailPage
          id="once"
          title="Once"
          sheet={EventSheet}
          back={{ id: "same", label: "Earlier: Most weeks" }}
          side="left"
          text="Pick the days and how often. The event is on every one of them, up to a date, for a number of times or for good. Change it here and watch February."
          next={
            <>
              What the others in the family plan goes{" "}
              <TrailLink to="beside">next to yours</TrailLink>
            </>
          }
        >
          <RepeatDemo />
        </TrailPage>
        <TrailPage
          id="beside"
          title="Next to yours"
          sheet={EventSheet}
          back={{ id: "once", label: "Earlier: Once" }}
          side="right"
          text="Add the calendars that Liis and Jaan share with you, the dated pages from Soroi Notes and the public holidays. Untick one and the rest takes its room."
          next={
            <>
              Each block in the week opens, and inside is{" "}
              <TrailLink to="bring">what to bring</TrailLink>
            </>
          }
        >
          <LayersDemo />
        </TrailPage>
        <TrailPage
          id="bring"
          title="What to bring"
          sheet={EventSheet}
          back={{ id: "beside", label: "Earlier: Next to yours" }}
          side="left"
          text="An event has a place and notes. Start a line with [ ] and it becomes a box to tick, for you and for everyone who may change the calendar."
          next={
            <>
              That was one weekend. The rest of the year is in{" "}
              <TrailLink to="app">your calendar</TrailLink>
            </>
          }
        >
          <NotesDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="Soroi Calendar in February with the events of the whole family, each calendar in its own colour"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your calendar
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              By day, week or month, in the browser on a computer or a phone. A
              calendar from Google, Outlook or iCloud comes in with its iCal
              link. What is new lies under{" "}
              <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={EventSheet}
          back={{ id: "app", label: "Earlier: Your calendar" }}
          side="right"
          text="What is new in Calendar, latest first."
          next={
            <>
              And then comes <TrailLink to="next">next week</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <section
          id="next"
          data-sheet="next"
          className="mx-auto w-full max-w-6xl"
        >
          <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-10 px-4 pt-10 pb-8 sm:px-12 sm:pt-16 sm:pb-12">
            <h2 className="trail-title font-display font-semibold">
              Next week is empty
            </h2>
            <EmptyWeek signInHref={signInHref} />
          </div>
        </section>
      </TrailSections>
    </TrailLanding>
  );
}
