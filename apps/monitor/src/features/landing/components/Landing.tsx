import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { BadDaySheet } from "~/features/landing/components/BadDaySheet";
import { ChecksDemo } from "~/features/landing/components/ChecksDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { IssueDemo } from "~/features/landing/components/IssueDemo";
import { MonitorSheet } from "~/features/landing/components/MonitorSheet";
import { UpdatesDemo } from "~/features/landing/components/UpdatesDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="monitor" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="inbox" className="trail-statement font-display font-medium">
          One mistake breaks the page for everybody. In your inbox it is one
          error, and it opens on <TrailLink to="line">one line</TrailLink>
        </p>
        <TrailPage
          id="line"
          title="One line"
          sheet={MonitorSheet}
          back={{ id: "inbox", label: "Last check: the inbox" }}
          side="left"
          text="A small SDK in your app sends every error with its code. Your own lines come first, the library calls fold away. Copy it all as a prompt for your AI agent, or fix it yourself."
          next={
            <>
              The error came from a visitor. Monitor saw the page fail too,{" "}
              <TrailLink to="since">since 14:02</TrailLink>
            </>
          }
        >
          <IssueDemo />
        </TrailPage>
        <TrailPage
          id="since"
          title="Since 14:02"
          sheet={MonitorSheet}
          back={{ id: "line", label: "Last check: One line" }}
          side="right"
          text="Give Monitor an address. It opens it as often as every minute and writes down the answer. Here you decide how the page answers."
          next={
            <>
              While you fix it, your customers want{" "}
              <TrailLink to="word">a word from you</TrailLink>
            </>
          }
        >
          <ChecksDemo />
        </TrailPage>
        <TrailPage
          id="word"
          title="A word from you"
          sheet={MonitorSheet}
          back={{ id: "since", label: "Last check: Since 14:02" }}
          side="left"
          text="Open an incident and write what you know. It shows on your public status page, and everyone who asks gets the same link. Post one here."
          next={
            <>
              That was one error on one page. The rest is on{" "}
              <TrailLink to="app">one screen</TrailLink>
            </>
          }
        >
          <UpdatesDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The monitors of Tamme Pagar in Soroi Monitor, each with its state, its last 30 days and its uptime"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              One screen
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Every site with 90 days of history, and the errors of every app
              one tab away. SDKs for JavaScript, PHP, Python and Rust, and one
              JSON request from anything else. The fix can come from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Last check: One screen"
          side="left"
          sheet={MonitorSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={MonitorSheet}
          back={{ id: "mcp", label: "Last check: Your AI agent" }}
          side="right"
          text="What is new in Monitor, latest first."
          next={
            <>
              And the bakery? It had <TrailLink to="day">one bad day</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <BadDaySheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
