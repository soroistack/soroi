import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { accountLoginUrl } from "~/features/accounts/accounts";
import { BuyDemo } from "~/features/landing/components/BuyDemo";
import { DatabaseDemo } from "~/features/landing/components/DatabaseDemo";
import { DeploySurface } from "~/features/landing/components/DeploySurface";
import { DomainDemo } from "~/features/landing/components/DomainDemo";
import { HealthDemo } from "~/features/landing/components/HealthDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { NextPush } from "~/features/landing/components/NextPush";
import { PatchDemo } from "~/features/landing/components/PatchDemo";
import { RollbackDemo } from "~/features/landing/components/RollbackDemo";
import { ServerDemo } from "~/features/landing/components/ServerDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="deploy" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="live" className="trail-statement font-display font-medium">
          The push is live. People open it at{" "}
          <TrailLink to="domain">your domain</TrailLink>
        </p>
        <TrailPage
          id="domain"
          title="Your domain"
          sheet={DeploySurface}
          back={{ id: "live", label: "Pushed from The push is live" }}
          side="left"
          text="It stays where you bought it. Point one record at the server and HTTPS turns on by itself. Type yours to see the record."
          next={
            <>
              One app rarely fills a server. The next one goes on{" "}
              <TrailLink to="server">the same server</TrailLink>
            </>
          }
        >
          <DomainDemo />
        </TrailPage>
        <TrailPage
          id="server"
          title="The same server"
          sheet={DeploySurface}
          back={{ id: "domain", label: "Pushed from Your domain" }}
          side="right"
          text="Small apps share it, and each can have its own Postgres database there. Soroi Deploy sets DATABASE_URL for you. Add one more app."
          next={
            <>
              When it gets full, buy <TrailLink to="more">one more</TrailLink>
            </>
          }
        >
          <ServerDemo />
        </TrailPage>
        <TrailPage
          id="more"
          title="One more server"
          sheet={DeploySurface}
          back={{ id: "server", label: "Pushed from The same server" }}
          side="left"
          text="Buy servers right here, in Europe, the US or Singapore. Each one is only yours, with your own SSH key. When a size is sold out, put it in the queue, and Deploy launches it as soon as there is stock. Apps move to the new server with their data."
          next={
            <>
              What you would miss most lives in{" "}
              <TrailLink to="data">the database</TrailLink>
            </>
          }
        >
          <BuyDemo />
        </TrailPage>
        <TrailPage
          id="data"
          title="The database"
          sheet={DeploySurface}
          back={{ id: "more", label: "Pushed from One more server" }}
          side="right"
          text={
            <>
              Every app can have its own Postgres, on the server it runs on. A
              big one gets its own machine with{" "}
              <Link
                to="/database-hosting"
                className="text-fg decoration-line-strong hover:decoration-ion underline underline-offset-4 transition-colors duration-150"
              >
                database hosting
              </Link>
              . Both are backed up all day. Pick a minute and get it back.
            </>
          }
          next={
            <>
              Before a push reaches any of it, it has to pass a{" "}
              <TrailLink to="check">health check</TrailLink>
            </>
          }
        >
          <DatabaseDemo />
        </TrailPage>
        <TrailPage
          id="check"
          title="Health check"
          sheet={DeploySurface}
          back={{ id: "data", label: "Pushed from The database" }}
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
              And when the hole is not in your code, there are{" "}
              <TrailLink to="fixes">security fixes</TrailLink>
            </>
          }
        >
          <RollbackDemo />
        </TrailPage>
        <TrailPage
          id="fixes"
          title="Security fixes"
          sheet={DeploySurface}
          back={{ id: "back", label: "Pushed from The way back" }}
          side="left"
          text="Every 30 minutes Deploy reads the new vulnerabilities for Ubuntu, Docker, Postgres, Node.js, PHP and the popular packages. It shows the critical ones and if your servers have them. Most fixes go on by themselves."
          next={
            <>
              All of it is on one page, with{" "}
              <TrailLink to="app">your servers</TrailLink>
            </>
          }
        >
          <PatchDemo />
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
              Your servers
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              See how busy each one is, read the logs of an app as it runs, and
              see what the month costs. Firewalls, file storage and a list of
              who changed what are here too. You can run it all by hand, or ask{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Pushed from Your servers"
          side="right"
          sheet={DeploySurface}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={DeploySurface}
          back={{ id: "mcp", label: "Pushed from Your AI agent" }}
          side="left"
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
