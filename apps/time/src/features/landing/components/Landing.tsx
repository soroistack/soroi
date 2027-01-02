import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { CleanupDemo } from "~/features/landing/components/CleanupDemo";
import { DaySheet } from "~/features/landing/components/DaySheet";
import { DemoWorkspace } from "~/features/landing/components/DemoWorkspace";
import { ExportDemo } from "~/features/landing/components/ExportDemo";
import { FirstEntry } from "~/features/landing/components/FirstEntry";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { TimerDemo } from "~/features/landing/components/TimerDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoWorkspace>
      <TrailLanding app="time" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="sixth" className="trail-statement font-display font-medium">
            On the 30th nobody remembers the 6th. So on the 6th,{" "}
            <TrailLink to="start">press Start</TrailLink>
          </p>
          <TrailPage
            id="start"
            title="Press Start"
            sheet={DaySheet}
            back={{ id: "sixth", label: "Again: The 6th" }}
            side="left"
            text="Say what you do, pick a project and start. This timer is real. Stop it, open the entry and change what you like. It stays in this tab."
            next={
              <>
                Some evenings nobody presses Stop. Those hours wait in{" "}
                <TrailLink to="clean">Clean up</TrailLink>
              </>
            }
          >
            <TimerDemo />
          </TrailPage>
          <TrailPage
            id="clean"
            title="Clean up"
            sheet={DaySheet}
            back={{ id: "start", label: "Again: Press Start" }}
            side="right"
            text="A timer that ran all night, work without a project, a click by mistake. Fix them before the client sees them. When only Jaan knows, ask him, and you both see what he changed."
            next={
              <>
                What is left is right, and goes into{" "}
                <TrailLink to="export">the export</TrailLink>
              </>
            }
          >
            <CleanupDemo />
          </TrailPage>
          <TrailPage
            id="export"
            title="The export"
            sheet={DaySheet}
            back={{ id: "clean", label: "Again: Clean up" }}
            side="left"
            text="Round the hours up if you agreed on that. The entries keep their real length, and the client pays for the billed hours. Then lock the month, so nobody changes it after the invoice."
            next={
              <>
                April is closed, and May starts in{" "}
                <TrailLink to="app">your week</TrailLink>
              </>
            }
          >
            <ExportDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="A week of hours in Soroi Time with a running timer on top"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your week
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                You see your own hours. Owners and admins also see the team and
                the prices. Start the timer here or in the desktop app. If you
                forget to press Start, ask{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent back="Again: Your week" side="left" sheet={DaySheet} />
          <TrailPage
            id="changes"
            title="Changes"
            sheet={DaySheet}
            back={{ id: "mcp", label: "Again: Your AI agent" }}
            side="right"
            text="What is new in Time, latest first."
            next={
              <>
                Reading all this took time too. It is{" "}
                <TrailLink to="first">your first entry</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <section
            id="first"
            data-sheet="first"
            className="mx-auto w-full max-w-6xl"
          >
            <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-10 px-4 pt-10 pb-8 sm:px-12 sm:pt-16 sm:pb-12">
              <h2 className="trail-title font-display font-semibold">
                Your first entry
              </h2>
              <FirstEntry signInHref={signInHref} />
            </div>
          </section>
        </TrailSections>
      </TrailLanding>
    </DemoWorkspace>
  );
}
