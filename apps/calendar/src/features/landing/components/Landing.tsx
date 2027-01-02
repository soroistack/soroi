import {
  TrailAgent,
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
import { ShareDemo } from "~/features/landing/components/ShareDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="calendar" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="plans" className="trail-statement font-display font-medium">
          Everyone at home has plans of their own. Put them all{" "}
          <TrailLink to="beside">next to yours</TrailLink>
        </p>
        <TrailPage
          id="beside"
          title="Next to yours"
          sheet={EventSheet}
          back={{ id: "plans", label: "Earlier: Everyone's plans" }}
          side="left"
          text="Add the calendars that Liis and Jaan share with you, the dated pages from Soroi Notes and the public holidays. Untick one and the rest takes its room."
          next={
            <>
              Most weeks look like the last one. Write those down{" "}
              <TrailLink to="once">once</TrailLink>
            </>
          }
        >
          <LayersDemo />
        </TrailPage>
        <TrailPage
          id="once"
          title="Once"
          sheet={EventSheet}
          back={{ id: "beside", label: "Earlier: Next to yours" }}
          side="right"
          text="Pick the days and how often. The event is on every one of them, up to a date, for a number of times or for good. Change it here and watch February."
          next={
            <>
              Each block in the week opens, and inside is{" "}
              <TrailLink to="bring">what to bring</TrailLink>
            </>
          }
        >
          <RepeatDemo />
        </TrailPage>
        <TrailPage
          id="bring"
          title="What to bring"
          sheet={EventSheet}
          back={{ id: "once", label: "Earlier: Once" }}
          side="left"
          text="An event has a place and notes. Start a line with [ ] and it becomes a box to tick, for you and for everyone who may change the calendar."
          next={
            <>
              Liis and Jaan come along. Show them{" "}
              <TrailLink to="share">just the weekend</TrailLink>
            </>
          }
        >
          <NotesDemo />
        </TrailPage>
        <TrailPage
          id="share"
          title="Just the weekend"
          sheet={EventSheet}
          back={{ id: "bring", label: "Earlier: What to bring" }}
          side="right"
          text="You pick who sees each calendar and who may change it. Liis gets the weekend, not your work or your dentist. Change her access and look at her week."
          next={
            <>
              That was one weekend. The rest of the year is in{" "}
              <TrailLink to="app">your calendar</TrailLink>
            </>
          }
        >
          <ShareDemo />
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
              link. Busy week? Hand the planning to{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Earlier: Your calendar"
          side="right"
          sheet={EventSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={EventSheet}
          back={{ id: "mcp", label: "Earlier: Your AI agent" }}
          side="left"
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
