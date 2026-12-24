import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { accountLoginUrl } from "~/features/accounts/accounts";
import { DeploySurface } from "~/features/landing/components/DeploySurface";
import { DomainDemo } from "~/features/landing/components/DomainDemo";
import { HealthDemo } from "~/features/landing/components/HealthDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { NextPush } from "~/features/landing/components/NextPush";
import { RollbackDemo } from "~/features/landing/components/RollbackDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="deploy" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="broken" className="trail-statement font-display font-medium">
          A version that does not start never gets a visitor. It stops at the{" "}
          <TrailLink to="check">health check</TrailLink>
        </p>
        <TrailPage
          id="check"
          title="Health check"
          sheet={DeploySurface}
          back={{ id: "broken", label: "Pushed from Friday" }}
          side="left"
          text="The new version starts next to the old one and has to answer first. Below 400 it takes over. Anything else, and the old one stays. Pick an answer."
          next={
            <>
              Some mistakes answer just fine. For those there is{" "}
              <TrailLink to="back">the way back</TrailLink>
            </>
          }
        >
          <HealthDemo />
        </TrailPage>
        <TrailPage
          id="back"
          title="The way back"
          sheet={DeploySurface}
          back={{ id: "check", label: "Pushed from Health check" }}
          side="right"
          text="The version before stays on the server. A rollback starts it again with nothing to build. Try it on #41."
          next={
            <>
              Whichever version runs, people find it at{" "}
              <TrailLink to="domain">your domain</TrailLink>
            </>
          }
        >
          <RollbackDemo />
        </TrailPage>
        <TrailPage
          id="domain"
          title="Your domain"
          sheet={DeploySurface}
          back={{ id: "back", label: "Pushed from The way back" }}
          side="left"
          text="It stays where you bought it. Point one record at the server and HTTPS turns on by itself. Type yours to see the record."
          next={
            <>
              One app rarely fills a server. The next one goes on{" "}
              <TrailLink to="app">the same server</TrailLink>
            </>
          }
        >
          <DomainDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="Soroi Deploy with two servers, the apps on each one and the latest deploys"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The same server
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Small apps share it, and each can have its own Postgres, copied
              every night. For 30 days nobody can delete a copy. Your AI agent
              can plan changes over MCP, and what costs money or deletes waits
              for you. A bigger database gets its own machine with{" "}
              <Link
                to="/database-hosting"
                className="text-fg decoration-line-strong hover:decoration-ion underline underline-offset-4 transition-colors duration-150"
              >
                database hosting
              </Link>
              . What is new is under <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={DeploySurface}
          back={{ id: "app", label: "Pushed from The same server" }}
          side="right"
          text="What is new in Deploy, latest first."
          next={
            <>
              The next one is yours, with a{" "}
              <TrailLink to="next">git push</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <NextPush signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
